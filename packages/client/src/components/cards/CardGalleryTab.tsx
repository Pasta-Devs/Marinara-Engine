// ──────────────────────────────────────────────
// Card gallery: a card's own pictures, videos and video-call clips.
// One component for both libraries; the hooks pick the library's routes and caches.
// ──────────────────────────────────────────────
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type SyntheticEvent } from "react";
import { useTranslation as useUiTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { toast } from "sonner";
import {
  AlertTriangle,
  Camera,
  Check,
  Download,
  Film,
  Images as VersionImagesIcon,
  Link2,
  MoreHorizontal,
  RotateCcw,
  Scissors,
  Trash2,
  Upload,
  User,
  Wand2,
  X,
} from "lucide-react";
import {
  BACKGROUND_THUMBNAIL_WIDTH,
  type CardLibrary,
  type ConversationCallCharacterVideoClipKind,
} from "@marinara-engine/shared";
import {
  CardGalleryUploadError,
  cardGalleryKey,
  cardGalleryReplacePath,
  useCardGalleryClips,
  useCardGalleryImages,
  useDeleteCardGalleryClip,
  useDeleteCardGalleryImage,
  useGenerateCardCallVideoClips,
  useGenerateCardCustomCallVideoClip,
  useSetCardGalleryImageAsAvatar,
  useTagCardGalleryImage,
  useUpdateCardGalleryClipTrim,
  useUploadCardGalleryClip,
  useUploadCardGalleryImage,
  useUploadCardGalleryVideo,
  type CardGalleryImage,
  type CharacterCallVideoGenerationInput,
  type CharacterGalleryClip,
} from "../../hooks/use-characters";
import { useSaveGalleryDescription } from "../../hooks/use-gallery-descriptions";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { buildCardAssetMarkdown } from "../../lib/card-asset-links";
import { downloadUrlToDevice, shouldUseIosImageShare } from "../../lib/file-download";
import { cn, copyToClipboard } from "../../lib/utils";
import { isTouchDevice } from "../../lib/touch-device";
import { ContextMenu } from "../ui/ContextMenu";
import { CallClipGenerationModal } from "../ui/CallClipGenerationModal";
import { CustomEmojiTagButton } from "../ui/CustomEmojiTagButton";
import { EntityImageLightbox } from "../ui/EntityImageLightbox";
import { GalleryCleanUpButton } from "../ui/GalleryCleanUpButton";
import { GalleryDescribeButton } from "../ui/GalleryDescribeButton";
import { ImageUploadDropzone } from "../ui/ImageUploadDropzone";
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_QUIET, SHEET_BUTTON_SECONDARY } from "../ui/neutral-surface-styles";
import { Spinner } from "../ui/Spinner";
import { CardProseSectionHeader as SectionHeader } from "./CardProse";
import { useCardGallerySelection } from "./use-card-gallery-selection";

type CardGalleryMediaTab = "images" | "clips";

/**
 * A grid tile shows the server's small preview, never the original: a gallery of hundreds of full-size pictures
 * decoded every one of them at once, gigabytes of memory, and the page froze and flickered (#10400). The lightbox and
 * downloads keep the original.
 */
function cardGalleryTileSrc(url: string) {
  return /^\/api\/characters\/(?:personas\/)?[^/?#]+\/gallery\/file\/[^/?#]+$/.test(url)
    ? `${url}?w=${BACKGROUND_THUMBNAIL_WIDTH}`
    : url;
}

function cardGalleryClipSourceLabel(source: CharacterGalleryClip["source"], localizeUi: TFunction) {
  switch (source) {
    case "conversation-call":
      return localizeUi("ui.cards.gallery.clipSource.conversationCall");
    case "conversation-call-custom":
      return localizeUi("ui.cards.gallery.clipSource.conversationCallCustom");
    case "game-scene":
      return localizeUi("ui.cards.gallery.clipSource.gameScene");
    case "scene-video":
      return localizeUi("ui.cards.gallery.clipSource.sceneVideo");
    case "uploaded-video":
      return localizeUi("ui.cards.gallery.clipSource.uploadedVideo");
    default:
      return localizeUi("ui.cards.gallery.clipSource.video");
  }
}

function formatClipDate(value: string | null, localizeUi: TFunction) {
  if (!value) return localizeUi("ui.characters.characterclipcard.notGenerated");
  return new Date(value).toLocaleDateString();
}

function canDeleteCardGalleryClip(clip: CharacterGalleryClip) {
  if (clip.status === "generating") return false;
  if (clip.source === "conversation-call" && clip.status === "missing") return false;
  return true;
}

function cardGalleryClipDeleteMessage(clip: CharacterGalleryClip, localizeUi: TFunction) {
  return localizeUi(
    clip.source === "conversation-call"
      ? "ui.cards.gallery.deleteCallClipMessage"
      : "ui.cards.gallery.deleteClipMessage",
  );
}

function isCardCallVideoClip(clip: CharacterGalleryClip) {
  return clip.source === "conversation-call" || clip.source === "conversation-call-custom";
}

function isCardGalleryVideoClip(clip: CharacterGalleryClip) {
  return !isCardCallVideoClip(clip);
}

function forceSilentCardCallClipVideo(video: HTMLVideoElement | null) {
  if (!video) return;
  if (!video.defaultMuted) video.defaultMuted = true;
  if (!video.muted) video.muted = true;
  if (video.volume !== 0) video.volume = 0;
}

function keepCardCallClipVideoSilent(event: SyntheticEvent<HTMLVideoElement>) {
  forceSilentCardCallClipVideo(event.currentTarget);
}

function readClipTrimStart(clip: Pick<CharacterGalleryClip, "trimStartSeconds">) {
  const value = clip.trimStartSeconds;
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
}

function readClipTrimEnd(clip: Pick<CharacterGalleryClip, "trimEndSeconds">) {
  const value = clip.trimEndSeconds;
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

function roundClipTrimSecond(value: number) {
  return Math.round(Math.max(0, value) * 1000) / 1000;
}

function seekCardCallClipToTrimStart(video: HTMLVideoElement, clip: CharacterGalleryClip) {
  const start = readClipTrimStart(clip);
  const end = readClipTrimEnd(clip);
  if (video.duration > 0 && end !== null && start >= end) return;
  if (video.currentTime + 0.03 < start || (end !== null && video.currentTime >= end)) {
    video.currentTime = start;
  }
}

function handleCardCallClipTimeUpdate(
  video: HTMLVideoElement,
  clip: CharacterGalleryClip,
  options?: { loop?: boolean },
) {
  const start = readClipTrimStart(clip);
  // The looping trim preview wraps to 0 at the natural end; a playing preview goes back to the trim start.
  if (options?.loop && !video.paused && video.currentTime < start - 0.03) {
    video.currentTime = start;
    return;
  }
  const end = readClipTrimEnd(clip);
  if (end === null || video.currentTime < end - 0.03) return;
  // A playing preview that reaches the natural end still reads as playing here; a paused scrub never does.
  const wasPlaying = !video.paused;
  video.currentTime = start;
  if (!options?.loop) video.pause();
  else if (wasPlaying) void video.play().catch(() => undefined);
}

function formatTrimSecond(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "full";
  return `${roundClipTrimSecond(value).toFixed(2)}s`;
}

function cardClipTrimLabel(clip: CharacterGalleryClip) {
  const start = readClipTrimStart(clip);
  const end = readClipTrimEnd(clip);
  if (start <= 0 && end === null) return null;
  return `${formatTrimSecond(start)} -> ${formatTrimSecond(end)}`;
}

const CARD_CLIP_STATUS_KEYS = {
  missing: "ui.characters.characterclipcard.notGenerated",
  generating: "ui.cards.gallery.clipStatus.generating",
  ready: "ui.cards.gallery.clipStatus.ready",
  error: "ui.cards.gallery.clipStatus.error",
} as const;

/** The strings that name the library; everything else is the same for both. */
const CARD_GALLERY_COPY = {
  character: {
    title: "ui.characters.charactergallerytab.characterGallery",
    subtitle: "ui.characters.charactergallerytab.keepCharacterImagesAndGeneratedVideosAttachedToThis",
    helpText: "ui.cards.gallery.character.help",
    deleteImageTitle: "ui.characters.charactergallerytab.deleteCharacterImage",
    deleteImageMessage: "ui.characters.charactergallerytab.deleteThisCharacterGalleryImage",
    deleteImageFailed: "ui.characters.charactergallerytab.failedToDeleteCharacterImage",
    avatarUpdated: "ui.characters.charactergallerytab.characterAvatarUpdated",
    avatarFailed: "ui.characters.charactergallerytab.failedToUpdateCharacterAvatar",
    uploadImages: "ui.characters.charactergallerytab.uploadCharacterImages",
    dropImages: "ui.cards.gallery.character.dropImages",
    imageAlt: "ui.cards.gallery.character.imageAlt",
    noImages: "ui.characters.charactergallerytab.noCharacterImagesYet",
    uploadVideos: "ui.characters.charactervideosgallery.uploadCharacterVideos",
    dropVideos: "ui.cards.gallery.character.dropVideos",
    noVideos: "ui.characters.charactervideosgallery.noCharacterVideosYet",
    noVideosHint: "ui.cards.gallery.character.noVideosHint",
    fallbackName: "ui.cards.gallery.character.fallbackName",
  },
  persona: {
    title: "ui.personas.personagallerytab.personaGallery",
    subtitle: "ui.personas.personagallerytab.keepReferenceArtAlternateLooksAndGeneratedVideosAttached",
    helpText: undefined,
    deleteImageTitle: "ui.personas.personagallerytab.deletePersonaImage",
    deleteImageMessage: "ui.personas.personagallerytab.deleteThisPersonaGalleryImage",
    deleteImageFailed: "ui.personas.personagallerytab.failedToDeletePersonaImage",
    avatarUpdated: "ui.personas.personagallerytab.personaAvatarUpdated",
    avatarFailed: "ui.personas.personagallerytab.failedToUpdatePersonaAvatar",
    uploadImages: "ui.personas.personagallerytab.uploadPersonaImages",
    dropImages: "ui.cards.gallery.persona.dropImages",
    imageAlt: "ui.cards.gallery.persona.imageAlt",
    noImages: "ui.personas.personagallerytab.noPersonaImagesYet",
    uploadVideos: "ui.personas.personavideosgallery.uploadPersonaVideos",
    dropVideos: "ui.cards.gallery.persona.dropVideos",
    noVideos: "ui.personas.personavideosgallery.noPersonaVideosYet",
    noVideosHint: "ui.cards.gallery.persona.noVideosHint",
    fallbackName: "ui.cards.gallery.persona.fallbackName",
  },
} as const;

/**
 * The persona editor runs every avatar write through one queue (save, upload, remove, delete), so it lends the
 * gallery its own "set as avatar" call and busy state. Without it, the gallery sets the avatar itself.
 */
export type CardGalleryAvatarControl = {
  busy: boolean;
  pending: boolean;
  onSetAvatar: (image: CardGalleryImage) => void;
};

export function CardGalleryTab({
  library,
  cardId,
  cardName,
  onCreateCharacterSheet,
  avatarControl,
}: {
  library: CardLibrary;
  cardId: string;
  cardName?: string;
  onCreateCharacterSheet: () => void;
  avatarControl?: CardGalleryAvatarControl;
}) {
  const { t: localizeUi } = useUiTranslation();
  const copy = CARD_GALLERY_COPY[library];
  const [mediaTab, setMediaTab] = useState<CardGalleryMediaTab>("images");
  const { data: images, isLoading } = useCardGalleryImages(library, cardId);
  const upload = useUploadCardGalleryImage(library, cardId);
  const remove = useDeleteCardGalleryImage(library, cardId);
  const setAvatar = useSetCardGalleryImageAsAvatar(library, cardId);
  const tag = useTagCardGalleryImage(library, cardId);
  const galleryKey = cardGalleryKey(library, cardId);
  const describeTarget = { scope: library, ownerId: cardId } as const;
  const saveDescription = useSaveGalleryDescription(describeTarget, galleryKey);
  const {
    lightbox,
    displayedImages,
    versionCounts,
    setLightbox,
    selectingImages,
    setSelectingImages,
    selectedImageIds,
    setSelectedImageIds,
    selectedImages,
    leaveImageSelection,
    toggleImageSelection,
  } = useCardGallerySelection(images);

  const handleUpload = useCallback(
    (files: File[]) => {
      if (files.length === 0) return;
      upload.mutate(files, {
        onError: (error) =>
          toast.error(
            error instanceof CardGalleryUploadError
              ? localizeUi("ui.cards.gallery.uploadFailed", { count: error.failedCount })
              : error.message,
          ),
      });
    },
    [upload, localizeUi],
  );

  const handleDelete = useCallback(
    async (image: CardGalleryImage) => {
      if (
        !(await showConfirmDialog({
          title: localizeUi(copy.deleteImageTitle),
          message: localizeUi(copy.deleteImageMessage),
          confirmLabel: localizeUi("lorebook.editor.batch.delete"),
          tone: "destructive",
        }))
      ) {
        return;
      }
      try {
        await remove.mutateAsync(image.id);
        if (lightbox) setLightbox(null);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : localizeUi(copy.deleteImageFailed));
      }
    },
    [setLightbox, lightbox, remove, localizeUi, copy],
  );

  const handleSetAvatar = useCallback(
    async (image: CardGalleryImage) => {
      if (avatarControl) {
        avatarControl.onSetAvatar(image);
        return;
      }
      try {
        await setAvatar.mutateAsync(image.id);
        toast.success(localizeUi(copy.avatarUpdated));
      } catch (error) {
        toast.error(error instanceof Error ? error.message : localizeUi(copy.avatarFailed));
      }
    },
    [avatarControl, setAvatar, localizeUi, copy],
  );
  const avatarBusy = avatarControl ? avatarControl.busy : setAvatar.isPending;
  const avatarPending = avatarControl ? avatarControl.pending : setAvatar.isPending;

  const handleDownloadImage = async (image: CardGalleryImage) => {
    if (shouldUseIosImageShare()) {
      setLightbox(image);
      return;
    }
    try {
      await downloadUrlToDevice(image.url, image.filePath.split(/[\\/]/).pop() || `gallery-${image.id}.png`);
    } catch {
      toast.error(localizeUi("ui.chat.chatgallery.downloadFailed"));
    }
  };

  const handleBatchDownload = useCallback(async () => {
    if (selectedImages.length === 0) return;
    if (
      !(await showConfirmDialog({
        title: localizeUi("ui.gallery.batch.downloadTitle"),
        message: localizeUi("ui.gallery.batch.downloadMessage", { count: selectedImages.length }),
        confirmLabel: localizeUi("ui.gallery.batch.download"),
      }))
    ) {
      return;
    }
    try {
      let failedDownloads = 0;
      for (const [index, image] of selectedImages.entries()) {
        try {
          await downloadUrlToDevice(
            image.url,
            image.filePath.split("/").pop() || `${library}-gallery-${index + 1}.png`,
          );
        } catch {
          failedDownloads += 1;
        }
      }
      if (failedDownloads > 0) {
        toast.error(
          localizeUi("ui.gallery.batch.downloadPartial", {
            completed: selectedImages.length - failedDownloads,
            count: selectedImages.length,
            failed: failedDownloads,
          }),
        );
        return;
      }
      toast.success(localizeUi("ui.gallery.batch.downloadStarted", { count: selectedImages.length }));
    } catch {
      toast.error(localizeUi("ui.gallery.batch.downloadFailed"));
    }
  }, [library, localizeUi, selectedImages]);

  const handleBatchDelete = useCallback(async () => {
    if (selectedImages.length === 0) return;
    if (
      !(await showConfirmDialog({
        title: localizeUi("ui.gallery.batch.deleteTitle"),
        message: localizeUi("ui.gallery.batch.deleteMessage", { count: selectedImages.length }),
        confirmLabel: localizeUi("ui.gallery.batch.delete"),
        tone: "destructive",
      }))
    ) {
      return;
    }
    try {
      for (const image of selectedImages) await remove.mutateAsync(image.id);
      toast.success(localizeUi("ui.gallery.batch.deleted", { count: selectedImages.length }));
      leaveImageSelection();
    } catch {
      toast.error(localizeUi(copy.deleteImageFailed));
    }
  }, [leaveImageSelection, localizeUi, remove, selectedImages, copy]);

  // Copies the PORTABLE image reference (card://self/gallery/<file>) — resolves
  // to whichever character speaks the message, so it survives export/import
  // where character ids are regenerated. Filenames round-trip in native exports.
  // Characters only: card://self resolves to the speaking character, never to the player's persona.
  const handleCopyReference = useCallback(
    async (image: CardGalleryImage) => {
      const filename = image.filePath.split("/").pop() ?? "";
      if (!filename) return;
      const label = image.prompt.trim() || filename.replace(/\.[^.]+$/, "");
      const ok = await copyToClipboard(
        buildCardAssetMarkdown(label, `card://self/gallery/${encodeURIComponent(filename)}`),
      );
      if (ok) toast.success(localizeUi("ui.characters.charactergallerytab.referenceCopied"));
      else toast.error(localizeUi("ui.characters.charactergallerytab.failedToCopyReference"));
    },
    [localizeUi],
  );

  // Touch screens have no hover to hide a tile's buttons until wanted: one ⋯ opens them as a menu, as in the chat's
  // gallery, instead of Delete and the rest sitting over every picture (QC panel 6, p10-14).
  const touchMenu = isTouchDevice();
  const [imageMenu, setImageMenu] = useState<{ image: CardGalleryImage; x: number; y: number } | null>(null);

  return (
    <div className="space-y-6">
      <SectionHeader
        title={localizeUi(copy.title)}
        subtitle={localizeUi(copy.subtitle)}
        helpText={copy.helpText ? localizeUi(copy.helpText) : undefined}
      />

      <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-1">
        {[
          {
            id: "images" as const,
            label: localizeUi("ui.cards.gallery.tabImages"),
            icon: Camera,
            count: displayedImages.length,
          },
          { id: "clips" as const, label: localizeUi("ui.cards.gallery.tabVideos"), icon: Film, count: null },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = mediaTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMediaTab(tab.id)}
              aria-pressed={active}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
                active
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm"
                  : "text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]",
              )}
            >
              <Icon size="0.8rem" />
              <span>{tab.label}</span>
              {typeof tab.count === "number" ? <span className="text-[0.65rem] opacity-70">{tab.count}</span> : null}
            </button>
          );
        })}
      </div>

      {mediaTab === "images" ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (selectingImages) leaveImageSelection();
                  else setSelectingImages(true);
                }}
                className="mari-editor-action inline-flex"
              >
                {selectingImages ? <X size="0.875rem" /> : <Check size="0.875rem" />}
                {localizeUi(selectingImages ? "ui.gallery.batch.cancel" : "ui.gallery.batch.selectImages")}
              </button>
              <button
                type="button"
                disabled={!images?.length}
                onClick={() => {
                  setSelectingImages(true);
                  setSelectedImageIds(new Set(displayedImages.map((image) => image.id)));
                }}
                className="mari-editor-action inline-flex disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Check size="0.875rem" />
                {localizeUi("ui.gallery.batch.selectAll")}
              </button>
              {selectingImages ? (
                <span className="text-xs font-semibold text-[var(--muted-foreground)]">
                  {localizeUi("ui.gallery.batch.selected", { count: selectedImages.length })}
                </span>
              ) : null}
              {selectingImages ? (
                <>
                  <GalleryDescribeButton images={selectedImages} target={describeTarget} queryKey={galleryKey} />
                  <GalleryCleanUpButton
                    images={selectedImages}
                    replacePath={(imageId) => cardGalleryReplacePath(library, cardId, imageId)}
                    queryKey={galleryKey}
                  />
                </>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onCreateCharacterSheet}
              className="mari-editor-action mari-editor-action--primary inline-flex max-sm:w-full max-sm:justify-center"
            >
              <Wand2 size="0.875rem" />
              {localizeUi("ui.characters.charactersheet.createWithAi")}
            </button>
          </div>

          <p className="rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs leading-relaxed text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
            {localizeUi("ui.gallery.batch.hint")}
          </p>

          <ImageUploadDropzone
            label={localizeUi(copy.uploadImages)}
            pending={upload.isPending}
            pendingLabel={localizeUi("editor.save.uploading")}
            dragLabel={localizeUi(copy.dropImages)}
            onFilesSelected={handleUpload}
            icon={<Upload size="1rem" />}
            className="w-full"
          />

          {isLoading ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 md:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="shimmer aspect-square rounded-xl" />
              ))}
            </div>
          ) : images && images.length > 0 ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 md:grid-cols-4">
              {displayedImages.map((image) => (
                <div
                  key={image.id}
                  className={cn(
                    "mari-gallery-card group relative overflow-hidden rounded-xl border bg-[var(--card)] transition-all hover:shadow-md",
                    selectedImageIds.has(image.id)
                      ? "border-[var(--primary)] ring-2 ring-[var(--primary)]/45"
                      : "border-[var(--border)] hover:border-[var(--primary)]/30",
                  )}
                >
                  {(versionCounts.get(image.id) ?? 0) > 1 && (
                    <span
                      className="pointer-events-none absolute left-2 top-2 z-10 inline-flex items-center gap-1 rounded-md bg-[var(--sidebar)] px-2 py-1 text-xs text-[var(--foreground)] shadow-sm"
                      aria-label={localizeUi("chat.imageVersions.count", { count: versionCounts.get(image.id) })}
                    >
                      <VersionImagesIcon size="0.875rem" />
                      {versionCounts.get(image.id)}
                    </span>
                  )}
                  {!selectingImages ? (
                    <CustomEmojiTagButton
                      image={image}
                      allowBackground
                      onApply={(patch) => tag.mutate({ imageId: image.id, patch })}
                      onDescribe={(description) => saveDescription.mutate({ imageId: image.id, description })}
                    />
                  ) : (
                    <button
                      type="button"
                      aria-pressed={selectedImageIds.has(image.id)}
                      aria-label={localizeUi("ui.gallery.batch.toggleImage")}
                      onClick={() => toggleImageSelection(image.id)}
                      className={cn(
                        "absolute right-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded-full border shadow-lg transition-colors",
                        selectedImageIds.has(image.id)
                          ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                          : "border-white/65 bg-black/55 text-transparent hover:bg-black/75",
                      )}
                    >
                      <Check size="0.9rem" />
                    </button>
                  )}
                  <button
                    type="button"
                    className="block aspect-square w-full bg-[var(--secondary)]"
                    onClick={() => (selectingImages ? toggleImageSelection(image.id) : setLightbox(image))}
                  >
                    <img
                      src={cardGalleryTileSrc(image.url)}
                      alt={image.prompt || cardName || localizeUi(copy.imageAlt)}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-contain"
                    />
                  </button>
                  {touchMenu && !selectingImages ? (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        const rect = event.currentTarget.getBoundingClientRect();
                        setImageMenu({ image, x: rect.right, y: rect.bottom + 4 });
                      }}
                      aria-haspopup="menu"
                      aria-expanded={imageMenu?.image.id === image.id}
                      aria-label={localizeUi("ui.chat.chatgallery.imageActions")}
                      title={localizeUi("ui.chat.chatgallery.imageActions")}
                      className="absolute bottom-1 right-1 z-10 flex h-11 w-11 items-center justify-center rounded-full text-white"
                    >
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-black/55 shadow-sm backdrop-blur-sm">
                        <MoreHorizontal size="1rem" aria-hidden />
                      </span>
                    </button>
                  ) : null}
                  <div
                    // On touch the ⋯ above holds these; the bar (an invisible strip over the picture's lower part on
                    // phones) is only drawn while selecting.
                    hidden={touchMenu && !selectingImages}
                    className={cn(
                      "absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/75 via-black/25 to-transparent p-2 transition-opacity",
                      selectingImages && !selectedImageIds.has(image.id)
                        ? "pointer-events-none opacity-0"
                        : "opacity-0 group-hover:opacity-100 group-[&:focus-within]:opacity-100 max-md:opacity-100",
                    )}
                  >
                    <span className="max-w-[8rem] truncate text-[0.6875rem] font-medium text-white/85 max-md:hidden">
                      {new Date(image.createdAt).toLocaleDateString()}
                    </span>
                    <div className="ml-auto flex gap-1">
                      {!selectingImages ? (
                        <>
                          {library === "character" ? (
                            <button
                              type="button"
                              onClick={() => void handleCopyReference(image)}
                              className="rounded-lg bg-white/15 p-1.5 text-white transition-colors hover:bg-white/25"
                              title={localizeUi("ui.characters.charactergallerytab.copyImageReference")}
                            >
                              <Link2 size="0.75rem" />
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => void handleSetAvatar(image)}
                            disabled={avatarBusy}
                            className="inline-flex items-center justify-center rounded-lg bg-white/15 p-1.5 text-white transition-colors hover:bg-white/25 disabled:opacity-50"
                            title={localizeUi("ui.characters.charactergallerytab.setAsAvatar")}
                          >
                            {avatarPending ? <Spinner size="sm" /> : <User size="0.75rem" />}
                          </button>
                        </>
                      ) : null}
                      {selectingImages ? (
                        <button
                          type="button"
                          onClick={() => void handleBatchDownload()}
                          className="rounded-lg bg-white/15 p-1.5 text-white transition-colors hover:bg-white/25"
                          title={localizeUi("ui.gallery.batch.download")}
                        >
                          <Download size="0.75rem" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="rounded-lg bg-white/15 p-1.5 text-white transition-colors hover:bg-white/25"
                          title={localizeUi("ui.characters.charactergallerytab.download")}
                          onClick={(event) => {
                            event.stopPropagation();
                            void handleDownloadImage(image);
                          }}
                        >
                          <Download size="0.75rem" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void (selectingImages ? handleBatchDelete() : handleDelete(image))}
                        disabled={remove.isPending}
                        className="rounded-lg bg-white/15 p-1.5 text-white transition-colors hover:bg-white/25 disabled:opacity-50"
                        title={localizeUi(selectingImages ? "ui.gallery.batch.delete" : "lorebook.editor.batch.delete")}
                      >
                        <Trash2 size="0.75rem" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-[var(--border)] py-12 text-center">
              <Camera size="1.75rem" className="text-[var(--muted-foreground)]/40" />
              <div>
                <p className="text-sm font-medium text-[var(--muted-foreground)]">{localizeUi(copy.noImages)}</p>
                <p className="mt-0.5 text-xs text-[var(--muted-foreground)]/60">
                  {localizeUi("ui.cards.gallery.noImagesHint", {
                    name: cardName || localizeUi(copy.fallbackName),
                  })}
                </p>
              </div>
            </div>
          )}
        </>
      ) : (
        <CardVideosGallery library={library} cardId={cardId} cardName={cardName} />
      )}

      {imageMenu && (
        <ContextMenu
          x={imageMenu.x}
          y={imageMenu.y}
          align="end"
          onClose={() => setImageMenu(null)}
          items={[
            ...(library === "character"
              ? [
                  {
                    label: localizeUi("ui.characters.charactergallerytab.copyImageReference"),
                    icon: <Link2 size="0.875rem" />,
                    onSelect: () => void handleCopyReference(imageMenu.image),
                  },
                ]
              : []),
            {
              label: localizeUi("ui.characters.charactergallerytab.setAsAvatar"),
              icon: <User size="0.875rem" />,
              disabled: avatarBusy,
              onSelect: () => void handleSetAvatar(imageMenu.image),
            },
            {
              label: localizeUi("ui.characters.charactergallerytab.download"),
              icon: <Download size="0.875rem" />,
              onSelect: () => void handleDownloadImage(imageMenu.image),
            },
            {
              label: localizeUi("lorebook.editor.batch.delete"),
              icon: <Trash2 size="0.875rem" />,
              destructive: true,
              disabled: remove.isPending,
              onSelect: () => void handleDelete(imageMenu.image),
            },
          ]}
        />
      )}
      {lightbox && (
        <EntityImageLightbox
          owner={{ kind: library, id: cardId }}
          image={lightbox}
          images={images}
          onClose={() => setLightbox(null)}
          onUseImage={(image) => void handleSetAvatar(image)}
          onDelete={(image) => void handleDelete(image)}
          busy={avatarBusy}
        />
      )}
    </div>
  );
}

function CardVideosGallery({ library, cardId, cardName }: { library: CardLibrary; cardId: string; cardName?: string }) {
  const { t: localizeUi } = useUiTranslation();
  const copy = CARD_GALLERY_COPY[library];
  const { data, isLoading } = useCardGalleryClips(library, cardId);
  const deleteClip = useDeleteCardGalleryClip(library, cardId);
  const uploadVideo = useUploadCardGalleryVideo(library, cardId);
  const [deletingClipId, setDeletingClipId] = useState<string | null>(null);
  const clips = (data?.clips ?? []).filter(isCardGalleryVideoClip);

  const handleUploadVideos = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      try {
        for (const file of files) {
          await uploadVideo.mutateAsync({ file });
        }
        toast.success(
          files.length === 1
            ? localizeUi("ui.characters.charactervideosgallery.videoUploaded")
            : localizeUi("ui.characters.charactervideosgallery.videosUploaded"),
        );
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : localizeUi("ui.characters.charactervideosgallery.couldNotUploadVideo"),
        );
      }
    },
    [uploadVideo, localizeUi],
  );

  const handleDeleteClip = useCallback(
    async (clip: CharacterGalleryClip) => {
      if (!canDeleteCardGalleryClip(clip)) return;
      if (
        !(await showConfirmDialog({
          title: localizeUi("ui.characters.charactervideosgallery.deleteClip"),
          message: cardGalleryClipDeleteMessage(clip, localizeUi),
          confirmLabel: localizeUi("lorebook.editor.batch.delete"),
          tone: "destructive",
        }))
      ) {
        return;
      }

      setDeletingClipId(clip.id);
      try {
        await deleteClip.mutateAsync(clip.id);
        toast.success(localizeUi("ui.characters.charactervideosgallery.videoDeleted"));
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : localizeUi("ui.characters.charactervideosgallery.couldNotDeleteVideo"),
        );
      } finally {
        setDeletingClipId(null);
      }
    },
    [deleteClip, localizeUi],
  );

  if (isLoading) {
    return (
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="shimmer aspect-video rounded-xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ImageUploadDropzone
        label={localizeUi(copy.uploadVideos)}
        pending={uploadVideo.isPending}
        pendingLabel={localizeUi("editor.save.uploading")}
        dragLabel={localizeUi(copy.dropVideos)}
        onFilesSelected={handleUploadVideos}
        icon={<Upload size="1rem" />}
        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
        fileKind="video"
        className="w-full"
      />

      {clips.length > 0 ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {clips.map((clip) => (
            <CardClipCard
              key={clip.id}
              clip={clip}
              cardName={cardName}
              deleting={deletingClipId === clip.id}
              generating={false}
              uploading={false}
              uploadDisabled
              generationDisabled
              onGenerate={() => undefined}
              onUpload={() => undefined}
              onDelete={handleDeleteClip}
              onEditTrim={() => undefined}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-[var(--border)] py-12 text-center">
          <Film size="1.75rem" className="text-[var(--muted-foreground)]/40" />
          <div>
            <p className="text-sm font-medium text-[var(--muted-foreground)]">{localizeUi(copy.noVideos)}</p>
            <p className="mt-0.5 text-xs text-[var(--muted-foreground)]/60">
              {localizeUi(copy.noVideosHint, { name: cardName || localizeUi(copy.fallbackName) })}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/** A card's video-call clips: the standard slots plus custom ones. Shown in the Sprites section. */
export function CardCallClipsGallery({
  library,
  cardId,
  cardName,
}: {
  library: CardLibrary;
  cardId: string;
  cardName?: string;
}) {
  const { t: localizeUi } = useUiTranslation();
  const fallbackName = localizeUi(CARD_GALLERY_COPY[library].fallbackName);
  const { data, isLoading } = useCardGalleryClips(library, cardId);
  const generateCallClips = useGenerateCardCallVideoClips(library, cardId);
  const generateCustomCallClip = useGenerateCardCustomCallVideoClip(library, cardId);
  const deleteClip = useDeleteCardGalleryClip(library, cardId);
  const updateClipTrim = useUpdateCardGalleryClipTrim(library, cardId);
  const uploadClip = useUploadCardGalleryClip(library, cardId);
  const [deletingClipId, setDeletingClipId] = useState<string | null>(null);
  const [generatingClipId, setGeneratingClipId] = useState<string | null>(null);
  const [uploadingClipId, setUploadingClipId] = useState<string | null>(null);
  const [trimClip, setTrimClip] = useState<CharacterGalleryClip | null>(null);
  const [generationDialogOpen, setGenerationDialogOpen] = useState(false);
  const [generationInitialKind, setGenerationInitialKind] = useState<ConversationCallCharacterVideoClipKind | null>(
    null,
  );
  const clipUploadInputRef = useRef<HTMLInputElement | null>(null);
  const pendingClipUploadRef = useRef<{ kind: string | null; label: string | null; clipId: string } | null>(null);
  const clips = (data?.clips ?? []).filter(isCardCallVideoClip);
  const standardCallClips = clips.filter((clip) => clip.source === "conversation-call");
  const customCallClipCount = clips.filter((clip) => clip.source === "conversation-call-custom").length;
  const readyCallClipCount = standardCallClips.filter((clip) => clip.status === "ready").length;
  const generationLockActive =
    data?.callVideoGenerating === true ||
    clips.some((clip) => isCardCallVideoClip(clip) && clip.status === "generating") ||
    generateCallClips.isPending ||
    generateCustomCallClip.isPending;
  const batchGenerationPending =
    (generateCallClips.isPending || generateCustomCallClip.isPending) && generatingClipId === null;

  const openGenerationDialog = useCallback((clip?: CharacterGalleryClip) => {
    const kind =
      clip?.source === "conversation-call" ? (clip.clipKind as ConversationCallCharacterVideoClipKind | null) : null;
    if (clip && !kind) return;
    setGenerationInitialKind(kind ?? null);
    setGenerationDialogOpen(true);
  }, []);

  const handleGenerateCallClips = useCallback(
    async (input: CharacterCallVideoGenerationInput) => {
      const standardKinds = input.clipKinds?.length ? input.clipKinds : input.clipKind ? [input.clipKind] : [];
      const customClip = input.customClip?.label.trim() && input.customClip.prompt.trim() ? input.customClip : null;
      const singleKind = standardKinds.length === 1 && !customClip ? standardKinds[0] : null;
      setGeneratingClipId(
        singleKind ? `call:${singleKind}` : customClip && standardKinds.length === 0 ? "custom-call:pending" : null,
      );
      try {
        if (standardKinds.length > 0) {
          await generateCallClips.mutateAsync({
            ...input,
            clipKinds: standardKinds,
            clipCount: standardKinds.length,
            customClip: null,
          });
        }
        if (customClip) {
          await generateCustomCallClip.mutateAsync({
            ...input,
            customClip,
          });
        }
        toast.success(
          customClip && standardKinds.length === 0
            ? localizeUi("ui.characters.charactercallclipsgallery.customCallClipGenerationStarted")
            : singleKind
              ? localizeUi("ui.characters.charactercallclipsgallery.callClipGenerationStarted")
              : customClip
                ? localizeUi("ui.characters.charactercallclipsgallery.callClipAndCustomClipGenerationStarted")
                : localizeUi("ui.characters.charactercallclipsgallery.callClipGenerationBatchStarted"),
        );
        setGenerationDialogOpen(false);
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : localizeUi("ui.characters.charactercallclipsgallery.couldNotStartCallClipGeneration"),
        );
      } finally {
        setGeneratingClipId(null);
      }
    },
    [generateCallClips, generateCustomCallClip, localizeUi],
  );

  const handleUploadClipFile = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      const pending = pendingClipUploadRef.current;
      event.target.value = "";
      if (!file || !pending) return;

      setUploadingClipId(pending.clipId);
      try {
        await uploadClip.mutateAsync({
          file,
          label: pending.label,
          kind: pending.kind,
        });
        toast.success(
          pending.kind
            ? localizeUi("ui.characters.charactercallclipsgallery.value1Uploaded", {
                value1: pending.label || localizeUi("ui.characters.charactercallclipsgallery.callClip"),
              })
            : localizeUi("ui.characters.charactercallclipsgallery.clipUploaded"),
        );
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : localizeUi("ui.characters.charactercallclipsgallery.couldNotUploadClip"),
        );
      } finally {
        pendingClipUploadRef.current = null;
        setUploadingClipId(null);
      }
    },
    [uploadClip, localizeUi],
  );

  const handleUploadCallClip = useCallback(
    (clip?: CharacterGalleryClip) => {
      if (uploadClip.isPending) return;
      const kind = clip?.source === "conversation-call" ? clip.clipKind : null;
      if (clip && !kind) return;
      pendingClipUploadRef.current = {
        kind,
        label: kind ? (clip?.label ?? null) : null,
        clipId: clip?.id ?? "custom-call:upload",
      };
      clipUploadInputRef.current?.click();
    },
    [uploadClip.isPending],
  );

  const handleDeleteClip = useCallback(
    async (clip: CharacterGalleryClip) => {
      if (!canDeleteCardGalleryClip(clip)) return;
      if (
        !(await showConfirmDialog({
          title: localizeUi("ui.characters.charactervideosgallery.deleteClip"),
          message: cardGalleryClipDeleteMessage(clip, localizeUi),
          confirmLabel: localizeUi("lorebook.editor.batch.delete"),
          tone: "destructive",
        }))
      ) {
        return;
      }

      setDeletingClipId(clip.id);
      try {
        await deleteClip.mutateAsync(clip.id);
        toast.success(
          clip.source === "conversation-call"
            ? localizeUi("ui.characters.charactercallclipsgallery.callClipReset")
            : localizeUi("ui.characters.charactercallclipsgallery.clipDeleted"),
        );
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : localizeUi("ui.characters.charactercallclipsgallery.couldNotDeleteClip"),
        );
      } finally {
        setDeletingClipId(null);
      }
    },
    [deleteClip, localizeUi],
  );

  const handleSaveTrim = useCallback(
    async (clip: CharacterGalleryClip, trim: { trimStartSeconds: number | null; trimEndSeconds: number | null }) => {
      try {
        await updateClipTrim.mutateAsync({
          clipId: clip.id,
          ...trim,
        });
        toast.success(localizeUi("ui.characters.charactercallclipsgallery.clipTrimSaved"));
        setTrimClip(null);
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : localizeUi("ui.characters.charactercallclipsgallery.couldNotSaveClipTrim"),
        );
      }
    },
    [updateClipTrim, localizeUi],
  );

  if (isLoading) {
    return (
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="shimmer aspect-video rounded-xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <input
        ref={clipUploadInputRef}
        type="file"
        accept="video/mp4,.mp4"
        className="hidden"
        onChange={handleUploadClipFile}
      />
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[var(--foreground)]">
            {localizeUi("ui.characters.charactercallclipsgallery.videoCallClips")}
          </p>
          <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
            {readyCallClipCount}/{standardCallClips.length || 6}{" "}
            {localizeUi("ui.characters.charactercallclipsgallery.standardReady")} {customCallClipCount}{" "}
            {localizeUi("ui.characters.charactercallclipsgallery.custom")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleUploadCallClip()}
            disabled={uploadClip.isPending}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-xs font-semibold text-[var(--foreground)] transition-colors hover:border-[var(--primary)]/50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {uploadClip.isPending && uploadingClipId === "custom-call:upload" ? (
              <Spinner size="sm" />
            ) : (
              <Upload size="0.85rem" />
            )}
            {localizeUi("ui.characters.charactercallclipsgallery.uploadExtra")}
          </button>
          <button
            type="button"
            onClick={() => openGenerationDialog()}
            disabled={generationLockActive}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--primary)] px-3 py-2 text-xs font-semibold text-[var(--primary-foreground)] transition-all hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60"
          >
            {batchGenerationPending ? <Spinner size="sm" /> : <Wand2 size="0.85rem" />}
            {batchGenerationPending
              ? localizeUi("ui.characters.charactercallclipsgallery.generating")
              : localizeUi("ui.characters.charactercallclipsgallery.generateClips")}
          </button>
        </div>
      </div>

      {clips.length > 0 ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {clips.map((clip) => (
            <CardClipCard
              key={clip.id}
              clip={clip}
              cardName={cardName}
              deleting={deletingClipId === clip.id}
              generating={generatingClipId === clip.id}
              uploading={uploadingClipId === clip.id}
              uploadDisabled={uploadClip.isPending}
              generationDisabled={generationLockActive}
              onGenerate={openGenerationDialog}
              onUpload={handleUploadCallClip}
              onDelete={handleDeleteClip}
              onEditTrim={setTrimClip}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-[var(--border)] py-12 text-center">
          <Film size="1.75rem" className="text-[var(--muted-foreground)]/40" />
          <div>
            <p className="text-sm font-medium text-[var(--muted-foreground)]">
              {localizeUi("ui.characters.charactercallclipsgallery.noCallClipsYet")}
            </p>
            <p className="mt-0.5 text-xs text-[var(--muted-foreground)]/60">
              {localizeUi("ui.cards.gallery.noCallClipsHint", { name: cardName || fallbackName })}
            </p>
          </div>
        </div>
      )}
      <CardClipTrimModal
        clip={trimClip}
        saving={updateClipTrim.isPending}
        onClose={() => setTrimClip(null)}
        onSave={handleSaveTrim}
      />
      <CallClipGenerationModal
        open={generationDialogOpen}
        entityName={cardName || fallbackName}
        initialKind={generationInitialKind}
        generating={generateCallClips.isPending || generateCustomCallClip.isPending}
        onClose={() => setGenerationDialogOpen(false)}
        onGenerate={handleGenerateCallClips}
      />
    </div>
  );
}

function CardClipPreviewVideo({ clip }: { clip: CharacterGalleryClip }) {
  const isCallVideoClip = isCardCallVideoClip(clip);
  return (
    <video
      src={clip.url ?? undefined}
      controls
      muted={isCallVideoClip}
      preload="metadata"
      className="h-full w-full bg-black object-contain"
      onLoadedMetadata={(event) => {
        if (isCallVideoClip) keepCardCallClipVideoSilent(event);
        seekCardCallClipToTrimStart(event.currentTarget, clip);
      }}
      onPlay={(event) => {
        if (isCallVideoClip) keepCardCallClipVideoSilent(event);
        seekCardCallClipToTrimStart(event.currentTarget, clip);
      }}
      onTimeUpdate={(event) => handleCardCallClipTimeUpdate(event.currentTarget, clip)}
      onVolumeChange={isCallVideoClip ? keepCardCallClipVideoSilent : undefined}
    />
  );
}

function CardClipTrimModal({
  clip,
  saving,
  onClose,
  onSave,
}: {
  clip: CharacterGalleryClip | null;
  saving: boolean;
  onClose: () => void;
  onSave: (
    clip: CharacterGalleryClip,
    trim: { trimStartSeconds: number | null; trimEndSeconds: number | null },
  ) => void | Promise<void>;
}) {
  const { t: localizeUi } = useUiTranslation();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [endIsNatural, setEndIsNatural] = useState(true);

  useEffect(() => {
    if (!clip) return;
    const nextStart = readClipTrimStart(clip);
    const nextEnd = readClipTrimEnd(clip);
    setDuration(null);
    setStart(nextStart);
    setEnd(nextEnd ?? 0);
    setEndIsNatural(nextEnd === null);
  }, [clip]);

  const handleLoadedMetadata = useCallback(
    (event: SyntheticEvent<HTMLVideoElement>) => {
      const video = event.currentTarget;
      keepCardCallClipVideoSilent(event);
      const videoDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      const nextEnd = readClipTrimEnd(clip ?? { trimEndSeconds: null }) ?? videoDuration;
      setDuration(videoDuration);
      setEnd((current) => (current > 0 ? Math.min(current, videoDuration || current) : nextEnd));
      video.currentTime = readClipTrimStart(clip ?? { trimStartSeconds: null });
    },
    [clip],
  );

  if (!clip || !clip.url || !isCardCallVideoClip(clip)) return null;

  const resolvedDuration = duration && duration > 0 ? duration : Math.max(end, readClipTrimEnd(clip) ?? 0, 1);
  const minGap = Math.min(0.1, Math.max(0.02, resolvedDuration / 20));
  const safeStart = Math.min(start, Math.max(0, end - minGap));
  const safeEnd = Math.max(end || resolvedDuration, safeStart + minGap);
  const durationKnown = Boolean(duration && duration > 0);
  const canSave = durationKnown && safeEnd > safeStart + 0.01;

  const handleStartChange = (event: ChangeEvent<HTMLInputElement>) => {
    const value = Number(event.target.value);
    if (!Number.isFinite(value)) return;
    setStart(Math.min(roundClipTrimSecond(value), Math.max(0, safeEnd - minGap)));
  };

  const handleEndChange = (event: ChangeEvent<HTMLInputElement>) => {
    const value = Number(event.target.value);
    if (!Number.isFinite(value)) return;
    setEnd(Math.max(roundClipTrimSecond(value), safeStart + minGap));
    setEndIsNatural(false);
  };

  const handleReset = () => {
    setStart(0);
    setEnd(resolvedDuration);
    setEndIsNatural(true);
    if (videoRef.current) videoRef.current.currentTime = 0;
  };

  const handleSave = () => {
    const trimStartSeconds = safeStart > 0.01 ? roundClipTrimSecond(safeStart) : null;
    const trimEndSeconds =
      endIsNatural || (duration !== null && safeEnd >= duration - 0.05) ? null : roundClipTrimSecond(safeEnd);
    void onSave(clip, { trimStartSeconds, trimEndSeconds });
  };

  const previewClip: CharacterGalleryClip = {
    ...clip,
    trimStartSeconds: safeStart > 0.01 ? safeStart : null,
    trimEndSeconds: endIsNatural ? null : safeEnd,
  };

  return (
    <Modal
      open={Boolean(clip)}
      onClose={onClose}
      title={localizeUi("ui.characters.charactercliptrimmodal.trimValue1", {
        value1: clip.label || localizeUi("ui.panels.ttsconfigcard.clip"),
      })}
      width="max-w-2xl"
      closeButtonClassName="max-sm:hidden"
      footer={
        <>
          <button type="button" onClick={handleSave} disabled={saving || !canSave} className={SHEET_BUTTON_PRIMARY}>
            {saving ? <Spinner size="sm" /> : <Scissors size="0.85rem" />}
            {localizeUi("ui.characters.charactercliptrimmodal.saveTrim")}
          </button>
          <button type="button" onClick={handleReset} className={SHEET_BUTTON_SECONDARY}>
            <RotateCcw size="0.85rem" />
            {localizeUi("ui.characters.charactercliptrimmodal.reset")}
          </button>
          <button type="button" onClick={onClose} className={SHEET_BUTTON_QUIET}>
            {localizeUi("chat.delete.dialog.cancel")}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-black">
          <video
            ref={videoRef}
            key={clip.id}
            src={clip.url}
            controls
            loop
            muted
            playsInline
            preload="metadata"
            className="aspect-video w-full object-contain"
            onLoadedMetadata={handleLoadedMetadata}
            onPlay={(event) => {
              keepCardCallClipVideoSilent(event);
              seekCardCallClipToTrimStart(event.currentTarget, previewClip);
            }}
            onTimeUpdate={(event) => handleCardCallClipTimeUpdate(event.currentTarget, previewClip, { loop: true })}
            onVolumeChange={keepCardCallClipVideoSilent}
          />
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted-foreground)]">
            <span>
              {localizeUi("ui.characters.charactercliptrimmodal.start")} {formatTrimSecond(safeStart)}
            </span>
            <span>
              {localizeUi("ui.characters.charactercliptrimmodal.end")}{" "}
              {endIsNatural ? localizeUi("ui.characters.charactercliptrimmodal.naturalEnd") : formatTrimSecond(safeEnd)}
            </span>
          </div>
          <div className="mt-3 grid gap-3">
            <label className="grid gap-1 text-xs font-medium text-[var(--foreground)]">
              {localizeUi("ui.characters.charactercliptrimmodal.start")}
              <input
                type="range"
                min={0}
                max={Math.max(0, safeEnd - minGap)}
                step={0.05}
                value={safeStart}
                disabled={!durationKnown}
                onChange={handleStartChange}
                className="w-full accent-[var(--primary)]"
              />
            </label>
            <label className="grid gap-1 text-xs font-medium text-[var(--foreground)]">
              {localizeUi("ui.characters.charactercliptrimmodal.end")}
              <input
                type="range"
                min={Math.min(resolvedDuration, safeStart + minGap)}
                max={resolvedDuration}
                step={0.05}
                value={Math.min(safeEnd, resolvedDuration)}
                disabled={!durationKnown}
                onChange={handleEndChange}
                className="w-full accent-[var(--primary)]"
              />
            </label>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function CardClipCard({
  clip,
  cardName,
  deleting,
  generating,
  uploading,
  uploadDisabled,
  generationDisabled,
  onGenerate,
  onUpload,
  onDelete,
  onEditTrim,
}: {
  clip: CharacterGalleryClip;
  cardName?: string;
  deleting: boolean;
  generating: boolean;
  uploading: boolean;
  uploadDisabled: boolean;
  generationDisabled: boolean;
  onGenerate: (clip: CharacterGalleryClip) => void | Promise<void>;
  onUpload: (clip: CharacterGalleryClip) => void;
  onDelete: (clip: CharacterGalleryClip) => void | Promise<void>;
  onEditTrim: (clip: CharacterGalleryClip) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const sourceLabel =
    clip.origin === "uploaded"
      ? localizeUi("ui.cards.gallery.clipUploaded")
      : cardGalleryClipSourceLabel(clip.source, localizeUi);
  const dateLabel = formatClipDate(clip.updatedAt ?? clip.createdAt, localizeUi);
  const isReady = clip.status === "ready" && Boolean(clip.url);
  const canDelete = canDeleteCardGalleryClip(clip);
  const isCallVideoClip = isCardCallVideoClip(clip);
  const canTrim = isReady && isCallVideoClip;
  const canGenerate =
    clip.source === "conversation-call" &&
    Boolean(clip.clipKind) &&
    (clip.status === "missing" || clip.status === "error");
  const canUploadSlot = clip.source === "conversation-call" && Boolean(clip.clipKind);
  const clipDetails = [clip.durationSeconds ? `${clip.durationSeconds}s` : null, clip.aspectRatio]
    .filter(Boolean)
    .join(" · ");
  const trimLabel = cardClipTrimLabel(clip);

  return (
    <div className="group overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] transition-all hover:border-[var(--primary)]/30 hover:shadow-md">
      <div className="relative aspect-video bg-[var(--secondary)]">
        {isReady && clip.url ? (
          <CardClipPreviewVideo clip={clip} />
        ) : (
          <div className="absolute inset-0">
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-xs text-[var(--muted-foreground)]">
              {clip.status === "generating" ? (
                <Spinner size="lg" className="text-[var(--primary)]" />
              ) : clip.status === "error" ? (
                <AlertTriangle size="1.25rem" className="text-[var(--destructive)]" />
              ) : (
                <Film size="1.25rem" className="opacity-50" />
              )}
              <span>{localizeUi(CARD_CLIP_STATUS_KEYS[clip.status])}</span>
            </div>
            {canGenerate || canUploadSlot ? (
              <div className="absolute inset-x-2 bottom-2 flex flex-wrap items-center justify-center gap-1.5">
                {canGenerate ? (
                  <button
                    type="button"
                    onClick={() => void onGenerate(clip)}
                    disabled={generationDisabled || generating}
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1 text-[0.7rem] font-semibold text-[var(--foreground)] opacity-0 shadow-sm transition-all hover:border-[var(--primary)]/50 hover:text-[var(--primary)] focus-visible:opacity-100 disabled:cursor-not-allowed disabled:text-[var(--muted-foreground)] group-hover:opacity-100 max-md:opacity-100"
                    title={localizeUi("ui.characters.characterclipcard.generateValue1", {
                      value1: clip.label || localizeUi("ui.characters.characterclipcard.callClip"),
                    })}
                  >
                    {generating ? <Spinner size="sm" /> : <Wand2 size="0.75rem" />}
                    <span>{localizeUi("ui.characters.characterclipcard.generate")}</span>
                  </button>
                ) : null}
                {canUploadSlot ? (
                  <button
                    type="button"
                    onClick={() => onUpload(clip)}
                    disabled={uploading || uploadDisabled || generationDisabled}
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1 text-[0.7rem] font-semibold text-[var(--foreground)] opacity-0 shadow-sm transition-all hover:border-[var(--primary)]/50 hover:text-[var(--primary)] focus-visible:opacity-100 disabled:cursor-not-allowed disabled:text-[var(--muted-foreground)] group-hover:opacity-100 max-md:opacity-100"
                    title={localizeUi("ui.characters.characterclipcard.uploadValue1", {
                      value1: clip.label || localizeUi("ui.characters.characterclipcard.callClip"),
                    })}
                  >
                    {uploading ? <Spinner size="sm" /> : <Upload size="0.75rem" />}
                    <span>{localizeUi("ui.characters.characterclipcard.upload")}</span>
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        )}
        <div className="pointer-events-none absolute left-2 top-2 rounded-md bg-black/65 px-2 py-1 text-[0.65rem] font-semibold text-white">
          {sourceLabel}
        </div>
        {trimLabel ? (
          <div className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-black/65 px-2 py-1 text-[0.65rem] font-semibold text-white">
            {trimLabel}
          </div>
        ) : null}
      </div>
      <div className="space-y-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[var(--foreground)]">
              {clip.label || cardName || localizeUi("ui.cards.gallery.clipFallbackName")}
            </p>
            <p className="mt-0.5 truncate text-[0.6875rem] text-[var(--muted-foreground)]">
              {clip.chatName
                ? localizeUi("ui.characters.characterclipcard.value1Value2", {
                    value1: clip.chatName,
                    value2: dateLabel,
                  })
                : dateLabel}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {canTrim ? (
              <button
                type="button"
                onClick={() => onEditTrim(clip)}
                className="rounded-lg border border-[var(--border)] bg-[var(--secondary)] p-1.5 text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)]"
                title={localizeUi("ui.characters.characterclipcard.trimLoop")}
                aria-label={localizeUi("ui.characters.charactercliptrimmodal.trimValue1", {
                  value1: clip.label || localizeUi("ui.panels.ttsconfigcard.clip"),
                })}
              >
                <Scissors size="0.75rem" />
              </button>
            ) : null}
            {canUploadSlot ? (
              <button
                type="button"
                onClick={() => onUpload(clip)}
                disabled={uploading || uploadDisabled || generationDisabled}
                className="inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--secondary)] p-1.5 text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-60"
                title={localizeUi("ui.characters.characterclipcard.uploadReplacement")}
                aria-label={localizeUi("ui.characters.characterclipcard.uploadReplacementForValue1", {
                  value1: clip.label || localizeUi("ui.panels.ttsconfigcard.clip"),
                })}
              >
                {uploading ? <Spinner size="sm" /> : <Upload size="0.75rem" />}
              </button>
            ) : null}
            {isReady && clip.url ? (
              <a
                href={clip.url}
                download
                className="rounded-lg border border-[var(--border)] bg-[var(--secondary)] p-1.5 text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)]"
                title={localizeUi("ui.characters.charactergallerytab.download")}
              >
                <Download size="0.75rem" />
              </a>
            ) : null}
            {canDelete ? (
              <button
                type="button"
                onClick={() => void onDelete(clip)}
                disabled={deleting}
                className="inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--secondary)] p-1.5 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-60"
                title={localizeUi("lorebook.editor.batch.delete")}
                aria-label={localizeUi("ui.characters.characterclipcard.deleteValue1", {
                  value1: clip.label || localizeUi("ui.panels.ttsconfigcard.clip"),
                })}
              >
                {deleting ? <Spinner size="sm" /> : <Trash2 size="0.75rem" />}
              </button>
            ) : null}
          </div>
        </div>
        {clip.prompt ? (
          <p className="line-clamp-2 text-xs leading-relaxed text-[var(--muted-foreground)]">{clip.prompt}</p>
        ) : null}
        {clipDetails ? <p className="text-[0.65rem] text-[var(--muted-foreground)]/70">{clipDetails}</p> : null}
      </div>
    </div>
  );
}
