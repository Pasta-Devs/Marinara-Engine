import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, IdCard, ImageIcon, ImagePlus, PencilLine, RotateCcw, Sticker, Wand2, X } from "lucide-react";
import { toastError } from "../../lib/error-text";
import { useConnections } from "../../hooks/use-connections";
import { useUIStore } from "../../stores/ui.store";
import { api } from "../../lib/api-client";
import { imageUrlToDataUrl } from "../../lib/read-file";
import { cn } from "../../lib/utils";
import { Modal } from "./Modal";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_QUIET, SHEET_BUTTON_SECONDARY } from "./neutral-surface-styles";
import { NeedsModelChip } from "../connections/NeedsModelChip";
import { ConnectionSelect } from "../connections/ConnectionSelect";
import { ImagePromptReviewModal, type ImagePromptOverride, type ImagePromptReviewItem } from "./ImagePromptReviewModal";
import { useTranslation as useUiTranslation } from "react-i18next";
import { gallerySheetGrid, parseGallerySheetNames } from "@marinara-engine/shared";
import {
  CharacterSheetReferenceRow,
  useLikenessReferences,
  type CharacterSheetReference,
} from "./character-sheet-reference";
import { GallerySheetCells, useGallerySheetCells, type GallerySheetCut } from "./GallerySheetCells";
import type { GalleryImageUploadMetadata } from "../../lib/gallery-image-upload";

/** What the gallery's "Generate with AI" can make. Sticker and emoji sheets save one picture per cell. */
export type GalleryCreateKind = "character-sheet" | "background" | "sticker-sheet" | "emoji-sheet";

export const GALLERY_CREATE_KINDS: readonly GalleryCreateKind[] = [
  "character-sheet",
  "background",
  "sticker-sheet",
  "emoji-sheet",
];

export type GalleryCreateResult = GalleryImageUploadMetadata &
  (
    | { kind: "character-sheet" | "background"; dataUrl: string }
    | { kind: "sticker-sheet" | "emoji-sheet"; items: GallerySheetCut[] }
  );

/** Gallery "Generate with AI": a type picker, each type with its own starting prompt, and one save for all. */
export type GalleryCreateOptions = {
  seeds: Record<GalleryCreateKind, string>;
  onSave: (result: GalleryCreateResult) => Promise<void>;
};

const DEFAULT_STICKER_NAMES = "happy, laughing, sad, angry, surprised, love, thinking, sleepy, thumbs up";
const DEFAULT_EMOJI_NAMES = "smile, laugh, cry, angry, shocked, heart eyes, thinking, sleepy, wink";

const GALLERY_KIND_LABEL_KEY: Record<GalleryCreateKind, string> = {
  "character-sheet": "ui.ui.avatargenerationmodal.kindCharacterSheet",
  background: "ui.ui.avatargenerationmodal.kindBackground",
  "sticker-sheet": "ui.ui.avatargenerationmodal.kindStickerSheet",
  "emoji-sheet": "ui.ui.avatargenerationmodal.kindEmojiSheet",
};
import { Spinner } from "./Spinner";
import { Select } from "./Select";
import { Checkbox } from "./Checkbox";
import { Input } from "./Input";

type AvatarGenerationModalProps = {
  open: boolean;
  title: string;
  /** "outfit": a wardrobe item's picture (#10462), framed head to feet and added to the item's pictures. */
  mode?: "avatar" | "outfit" | "character-sheet" | "cover";
  /** Offer the gallery's types (character sheet, background, stickers, emoji); `mode` is then ignored. */
  galleryCreate?: GalleryCreateOptions;
  entityName: string;
  defaultAppearance?: string;
  /** The draft's negative image tags (only when its image appearance is on); sent for an avatar, no field shown. */
  negativeTags?: string;
  defaultAvatarUrl?: string | null;
  /** The card's character sheet, offered where the avatar is offered as a likeness. */
  characterSheet?: CharacterSheetReference | null;
  neutralFullBodyReferenceUrl?: string | null;
  onClose: () => void;
  onUseAvatar: (avatarDataUrl: string, metadata?: GalleryImageUploadMetadata) => Promise<void> | void;
};

type AvatarGenerationResponse = GalleryImageUploadMetadata & {
  image: string;
  prompt: string;
};

type ImageConnectionOption = {
  id: string;
  name: string;
  model?: string;
  provider?: string;
  defaultForAgents?: boolean | string;
  takesReferencePictures?: boolean;
};

function isDefaultImageConnection(connection: ImageConnectionOption): boolean {
  return connection.defaultForAgents === true || connection.defaultForAgents === "true";
}

export function AvatarGenerationModal({
  open,
  title,
  mode: fixedMode = "avatar",
  galleryCreate,
  entityName,
  defaultAppearance,
  negativeTags,
  defaultAvatarUrl,
  characterSheet,
  neutralFullBodyReferenceUrl,
  onClose,
  onUseAvatar,
}: AvatarGenerationModalProps) {
  const { t: localizeUi } = useUiTranslation();
  const { data: connectionsList } = useConnections();
  const reviewImagePromptsBeforeSend = useUIStore((s) => s.reviewImagePromptsBeforeSend);
  const imagePortraitWidth = useUIStore((s) => s.imagePortraitWidth);
  const imagePortraitHeight = useUIStore((s) => s.imagePortraitHeight);
  const imageCharacterSheetWidth = useUIStore((s) => s.imageCharacterSheetWidth);
  const imageCharacterSheetHeight = useUIStore((s) => s.imageCharacterSheetHeight);
  const imageBackgroundWidth = useUIStore((s) => s.imageBackgroundWidth);
  const imageBackgroundHeight = useUIStore((s) => s.imageBackgroundHeight);
  const [galleryKind, setGalleryKind] = useState<GalleryCreateKind>("character-sheet");
  const mode = galleryCreate ? galleryKind : fixedMode;
  /** Each type keeps its own prompt draft while the dialog is open, so switching back loses nothing. */
  const galleryDraftsRef = useRef<Partial<Record<GalleryCreateKind, string>>>({});
  const [stickerNames, setStickerNames] = useState<Record<"sticker-sheet" | "emoji-sheet", string>>({
    "sticker-sheet": DEFAULT_STICKER_NAMES,
    "emoji-sheet": DEFAULT_EMOJI_NAMES,
  });
  const debugMode = useUIStore((s) => s.debugMode);
  const [appearance, setAppearance] = useState(defaultAppearance ?? "");
  const [connectionId, setConnectionId] = useState<string | null>(null);
  const [useNeutralFullBodyReference, setUseNeutralFullBodyReference] = useState(false);
  const [generatedAvatar, setGeneratedAvatar] = useState<string | null>(null);
  const [generatedPrompt, setGeneratedPrompt] = useState("");
  const [generatedMetadata, setGeneratedMetadata] = useState<GalleryImageUploadMetadata>({});
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reviewItems, setReviewItems] = useState<ImagePromptReviewItem[]>([]);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  /** The whole prompt, opened for editing: sent exactly as written instead of the one built from the fields. */
  const [fullPrompt, setFullPrompt] = useState<ImagePromptReviewItem | null>(null);
  const [fullPromptLoading, setFullPromptLoading] = useState(false);
  const reviewResolveRef = useRef<((overrides: ImagePromptOverride[] | null) => void) | null>(null);

  const imageConnections = useMemo(() => {
    if (!connectionsList) return [];
    return (connectionsList as ImageConnectionOption[])
      .filter((connection) => connection.provider === "image_generation")
      .sort((a, b) => Number(isDefaultImageConnection(b)) - Number(isDefaultImageConnection(a)));
  }, [connectionsList]);
  const defaultImageConnectionId = imageConnections.find(isDefaultImageConnection)?.id ?? null;
  const effectiveConnectionId = connectionId ?? defaultImageConnectionId ?? imageConnections[0]?.id ?? null;
  const isCharacterSheet = mode === "character-sheet";
  const isCover = mode === "cover";
  const isOutfit = mode === "outfit";
  const isBackground = mode === "background";
  const isStickerSheet = mode === "sticker-sheet" || mode === "emoji-sheet";
  const isWide = isCharacterSheet || isBackground;
  // Not for a place, a lorebook cover or the sheet itself.
  const offeredSheet = isCharacterSheet || isCover || isBackground ? null : (characterSheet ?? null);
  const sheetUnsupported =
    imageConnections.find((connection) => connection.id === effectiveConnectionId)?.takesReferencePictures === false;
  const likeness = useLikenessReferences(offeredSheet, sheetUnsupported);
  // Only the full prompt or an appearance can be drawn from, unless the sheet shows the looks.
  const nothingToDraw = fullPrompt ? !fullPrompt.prompt.trim() : !appearance.trim() && !likeness.sheetTicked;
  const sheetNames = useMemo(
    () => (isStickerSheet ? parseGallerySheetNames(stickerNames[mode]) : []),
    [isStickerSheet, mode, stickerNames],
  );
  const sheetGrid = gallerySheetGrid(sheetNames.length);
  const canvasWidth = isCharacterSheet
    ? imageCharacterSheetWidth
    : isBackground
      ? imageBackgroundWidth
      : imagePortraitWidth;
  // Covers and sticker sheets are square: the portrait width serves both sides (the server does the same).
  const canvasHeight = isCharacterSheet
    ? imageCharacterSheetHeight
    : isBackground
      ? imageBackgroundHeight
      : isCover || isStickerSheet
        ? imagePortraitWidth
        : imagePortraitHeight;
  const sheetCells = useGallerySheetCells(mode === "emoji-sheet" ? "emoji" : "sticker");

  useEffect(() => {
    if (!open) return;
    galleryDraftsRef.current = {};
    setStickerNames({ "sticker-sheet": DEFAULT_STICKER_NAMES, "emoji-sheet": DEFAULT_EMOJI_NAMES });
    setGalleryKind("character-sheet");
    sheetCells.reset();
    setAppearance(galleryCreate ? galleryCreate.seeds["character-sheet"] : (defaultAppearance ?? ""));
    likeness.reset();
    setUseNeutralFullBodyReference(false);
    setGeneratedAvatar(null);
    setGeneratedPrompt("");
    setGeneratedMetadata({});
    setReviewItems([]);
    setReviewSubmitting(false);
    setFullPrompt(null);
    // Seeds are read when the dialog opens; edits made since stay until it closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultAppearance, defaultAvatarUrl, open]);

  const switchGalleryKind = useCallback(
    (next: GalleryCreateKind) => {
      if (!galleryCreate || next === galleryKind) return;
      galleryDraftsRef.current[galleryKind] = appearance;
      setGalleryKind(next);
      setAppearance(galleryDraftsRef.current[next] ?? galleryCreate.seeds[next] ?? "");
      setGeneratedAvatar(null);
      setGeneratedPrompt("");
      setGeneratedMetadata({});
      setFullPrompt(null);
      sheetCells.reset();
    },
    [appearance, galleryCreate, galleryKind, sheetCells.reset],
  );

  useEffect(() => {
    if (!open) return;
    if (effectiveConnectionId) setConnectionId(effectiveConnectionId);
  }, [effectiveConnectionId, open]);

  useEffect(() => {
    return () => {
      reviewResolveRef.current?.(null);
      reviewResolveRef.current = null;
    };
  }, []);

  const openPromptReview = (items: ImagePromptReviewItem[]) =>
    new Promise<ImagePromptOverride[] | null>((resolve) => {
      reviewResolveRef.current = resolve;
      setReviewSubmitting(false);
      setReviewItems(items);
    });

  const closePromptReview = (overrides: ImagePromptOverride[] | null) => {
    const resolve = reviewResolveRef.current;
    reviewResolveRef.current = null;
    setReviewSubmitting(false);
    setReviewItems([]);
    resolve?.(overrides);
  };

  const payloadName = entityName.trim() || (isCover ? "Lorebook" : "Character");
  const buildPayload = (
    referenceImages?: string[],
    promptOverrides?: ImagePromptOverride[],
    options: { forPreview?: boolean } = {},
  ) => ({
    connectionId: effectiveConnectionId,
    purpose: mode,
    name: payloadName,
    // Without the character sheet the server wants a description; a card with none (or a hand-written full prompt)
    // still gets one. The preview is built from the fields alone, so rebuilding never wraps the open full prompt
    // inside itself.
    appearance:
      appearance.trim() ||
      (likeness.sheetTicked ? "" : (options.forPreview ? "" : fullPrompt?.prompt.trim()) || payloadName),
    ...(likeness.sheetTicked ? { characterSheetReference: true } : {}),
    negativeTags: negativeTags?.trim() || undefined,
    referenceImages,
    // An item's picture takes only the likeness from the avatar, not its clothes (NovelAI V5 reference outfit).
    ...(isOutfit ? { preferReferenceOutfit: false } : {}),
    stickers: isStickerSheet ? sheetNames : undefined,
    width: canvasWidth,
    height: canvasHeight,
    debugMode,
    promptOverrides,
  });

  /** The pictures ticked to go along, or undefined when none are. */
  const readReferenceImages = async () => {
    const referenceUrls = [
      isCharacterSheet && useNeutralFullBodyReference && neutralFullBodyReferenceUrl,
      // A background shows the place, not the character, so it sends no likeness.
      !isBackground && likeness.avatarTicked && defaultAvatarUrl,
      likeness.sheetTicked && offeredSheet?.url,
    ].filter((url): url is string => typeof url === "string" && url.length > 0);
    return referenceUrls.length
      ? Promise.all(
          referenceUrls.map((url) =>
            imageUrlToDataUrl(url, localizeUi("ui.ui.avatargenerationmodal.referenceImageReadFailed")),
          ),
        )
      : undefined;
  };

  /** Build the prompt from the fields as it would be sent, and open it for editing. */
  const openFullPrompt = async () => {
    if (!effectiveConnectionId || fullPromptLoading) return;
    setFullPromptLoading(true);
    try {
      // Another connection may draw a request with reference pictures, in its own style, so the preview gets them too.
      const preview = await api.post<{ items: ImagePromptReviewItem[] }>(
        "/characters/avatar-generation/preview",
        buildPayload(await readReferenceImages(), undefined, { forPreview: true }),
      );
      const item = preview.items[0];
      if (!item) throw new Error();
      setFullPrompt(item);
    } catch (error) {
      toastError(error, localizeUi("ui.ui.avatargenerationmodal.fullPromptFailed"));
    } finally {
      setFullPromptLoading(false);
    }
  };

  const handleGenerate = async () => {
    if (!effectiveConnectionId || generating) return;
    if (nothingToDraw) return;
    if (isStickerSheet && sheetNames.length === 0) return;
    setGenerating(true);
    sheetCells.reset();
    try {
      let promptOverrides: ImagePromptOverride[] | undefined;
      const referenceImages = await readReferenceImages();
      const payload = buildPayload(referenceImages);
      if (fullPrompt) {
        // The user wrote the prompt themselves, so it goes as written, with no second review.
        promptOverrides = [
          { id: fullPrompt.id, prompt: fullPrompt.prompt.trim(), negativePrompt: fullPrompt.negativePrompt },
        ];
      } else if (reviewImagePromptsBeforeSend) {
        const preview = await api.post<{ items: ImagePromptReviewItem[] }>(
          "/characters/avatar-generation/preview",
          payload,
        );
        if (preview.items.length > 0) {
          const overrides = await openPromptReview(preview.items);
          if (!overrides) return;
          promptOverrides = overrides;
          setReviewSubmitting(true);
        }
      }

      const result = await api.post<AvatarGenerationResponse>(
        "/characters/avatar-generation",
        buildPayload(referenceImages, promptOverrides),
      );
      setGeneratedAvatar(result.image);
      setGeneratedPrompt(result.prompt);
      const { image: _image, ...metadata } = result;
      setGeneratedMetadata(metadata);
      if (isStickerSheet) void sheetCells.cut(result.image, sheetGrid, sheetNames);
    } catch (error) {
      toastError(
        error,
        localizeUi(
          isCover
            ? "ui.ui.avatargenerationmodal.coverGenerationFailed"
            : isCharacterSheet
              ? "ui.ui.avatargenerationmodal.characterSheetGenerationFailed"
              : galleryCreate
                ? "ui.ui.avatargenerationmodal.galleryGenerationFailed"
                : "ui.ui.avatargenerationmodal.avatarGenerationFailed",
        ),
      );
    } finally {
      setReviewSubmitting(false);
      setGenerating(false);
    }
  };

  const handleUseAvatar = async () => {
    if (!generatedAvatar || saving) return;
    setSaving(true);
    try {
      if (galleryCreate) {
        if (mode === "sticker-sheet" || mode === "emoji-sheet") {
          await galleryCreate.onSave({ ...generatedMetadata, kind: mode, items: sheetCells.selectedItems });
        } else {
          await galleryCreate.onSave({
            ...generatedMetadata,
            kind: mode === "background" ? "background" : "character-sheet",
            dataUrl: generatedAvatar,
          });
        }
      } else {
        await onUseAvatar(generatedAvatar, generatedMetadata);
      }
      onClose();
    } catch (error) {
      toastError(
        error,
        localizeUi(
          isCover
            ? "ui.ui.avatargenerationmodal.failedToSaveGeneratedCover"
            : isCharacterSheet
              ? "ui.ui.avatargenerationmodal.failedToSaveGeneratedCharacterSheet"
              : galleryCreate
                ? "ui.ui.avatargenerationmodal.failedToSaveGalleryImages"
                : "ui.ui.avatargenerationmodal.failedToSaveGeneratedAvatar",
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  // The preview shows the fresh result, or the current picture until one exists.
  const previewSrc = generatedAvatar ?? defaultAvatarUrl ?? null;
  const previewAlt = localizeUi(
    generatedAvatar
      ? isCover
        ? "ui.ui.avatargenerationmodal.generatedCover"
        : isCharacterSheet
          ? "ui.ui.avatargenerationmodal.generatedCharacterSheet"
          : isBackground
            ? "ui.ui.avatargenerationmodal.generatedBackground"
            : isStickerSheet
              ? "ui.ui.avatargenerationmodal.generatedStickerSheet"
              : isOutfit
                ? "ui.ui.avatargenerationmodal.generatedOutfit"
                : "ui.ui.avatargenerationmodal.generatedAvatar"
      : isCover
        ? "ui.ui.avatargenerationmodal.currentCover"
        : "ui.ui.avatargenerationmodal.currentAvatar",
  );
  const selectedSheetCount = sheetCells.selectedItems.length;
  const saveDisabled =
    !generatedAvatar || generating || saving || (isStickerSheet && (sheetCells.busy || selectedSheetCount === 0));
  const saveLabel = isCover
    ? localizeUi("ui.ui.avatargenerationmodal.useCover")
    : isCharacterSheet
      ? localizeUi("ui.ui.avatargenerationmodal.saveAsCharacterSheet")
      : isBackground
        ? localizeUi("ui.ui.avatargenerationmodal.saveAsBackground")
        : mode === "sticker-sheet"
          ? localizeUi("ui.ui.avatargenerationmodal.saveStickers", { count: selectedSheetCount })
          : mode === "emoji-sheet"
            ? localizeUi("ui.ui.avatargenerationmodal.saveEmoji", { count: selectedSheetCount })
            : isOutfit
              ? localizeUi("ui.ui.avatargenerationmodal.addToPictures")
              : localizeUi("ui.ui.avatargenerationmodal.useAvatar");

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        closeDisabled={generating || saving}
        closeButtonClassName="max-sm:hidden"
        pullToClose={!generating}
        title={title}
        width="max-w-2xl"
        footer={
          <>
            {generatedAvatar && (
              <button type="button" onClick={handleUseAvatar} disabled={saveDisabled} className={SHEET_BUTTON_PRIMARY}>
                {saving ? (
                  <Spinner size="sm" />
                ) : isCharacterSheet ? (
                  <IdCard size="0.875rem" />
                ) : isBackground ? (
                  <ImageIcon size="0.875rem" />
                ) : isStickerSheet ? (
                  <Sticker size="0.875rem" />
                ) : (
                  <Camera size="0.875rem" />
                )}
                {saveLabel}
              </button>
            )}
            <button
              type="button"
              onClick={handleGenerate}
              disabled={
                !effectiveConnectionId ||
                nothingToDraw ||
                (isStickerSheet && sheetNames.length === 0) ||
                generating ||
                saving
              }
              className={generatedAvatar ? SHEET_BUTTON_SECONDARY : SHEET_BUTTON_PRIMARY}
            >
              {generating ? <Spinner size="sm" /> : <Wand2 size="0.875rem" />}
              {generatedAvatar
                ? localizeUi("ui.agents.secretplotpanel.regenerate")
                : localizeUi("ui.characters.characterclipcard.generate")}
            </button>
            <button type="button" onClick={onClose} disabled={generating || saving} className={SHEET_BUTTON_QUIET}>
              {localizeUi("chat.delete.dialog.cancel")}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_13rem]">
            <div className="min-w-0 space-y-4">
              {galleryCreate && (
                <div className="block space-y-1.5">
                  <span className="block text-xs font-medium text-[var(--foreground)]">
                    {localizeUi("ui.ui.avatargenerationmodal.createType")}
                  </span>
                  <span className="relative block">
                    <Select
                      label={localizeUi("ui.ui.avatargenerationmodal.createType")}
                      value={galleryKind}
                      onChange={(next) => switchGalleryKind(next as GalleryCreateKind)}
                      disabled={generating || saving}
                      className="mari-chrome-field h-9 w-full rounded-lg py-0 pl-3 pr-3 text-xs max-sm:min-h-11 max-sm:text-[13px] [@media(pointer:coarse)]:min-h-11"
                      options={GALLERY_CREATE_KINDS.map((kind) => ({
                        value: kind,
                        label: localizeUi(GALLERY_KIND_LABEL_KEY[kind]),
                      }))}
                    />
                  </span>
                </div>
              )}
              <label className="block space-y-1.5">
                <span className="block text-xs font-medium text-[var(--foreground)]">
                  {localizeUi("ui.agents.agenteditor.imageGenerationConnection")}
                </span>
                {imageConnections.length === 0 ? (
                  <NeedsModelChip kind="image" className="flex" />
                ) : (
                  <ConnectionSelect
                    job={localizeUi("connections.picker.job.avatarImages")}
                    kind="image"
                    value={effectiveConnectionId}
                    onChange={setConnectionId}
                    className="rounded-lg px-3 py-2 text-xs max-sm:min-h-11 max-sm:text-[13px]"
                  />
                )}
              </label>

              <label className="space-y-1.5">
                <span className="block text-xs font-medium text-[var(--foreground)]">
                  {localizeUi(
                    isCover
                      ? "ui.ui.avatargenerationmodal.coverPrompt"
                      : isCharacterSheet
                        ? "ui.ui.avatargenerationmodal.characterSheetPrompt"
                        : isBackground
                          ? "ui.ui.avatargenerationmodal.backgroundPrompt"
                          : mode === "sticker-sheet"
                            ? "ui.ui.avatargenerationmodal.stickerSheetPrompt"
                            : mode === "emoji-sheet"
                              ? "ui.ui.avatargenerationmodal.emojiSheetPrompt"
                              : isOutfit
                                ? "ui.ui.avatargenerationmodal.outfitPrompt"
                                : "ui.ui.avatargenerationmodal.avatarPrompt",
                  )}
                </span>
                <textarea
                  value={appearance}
                  onChange={(event) => setAppearance(event.target.value)}
                  rows={7}
                  className="w-full resize-y rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs max-sm:text-base leading-relaxed text-[var(--foreground)] outline-none ring-1 ring-transparent transition-all placeholder:text-[var(--muted-foreground)] focus:ring-[var(--primary)]/40"
                  placeholder={localizeUi(
                    isCover
                      ? "ui.ui.avatargenerationmodal.describeTheCover"
                      : isCharacterSheet
                        ? "ui.ui.avatargenerationmodal.describeCanonicalCharacterSheet"
                        : isBackground
                          ? "ui.ui.avatargenerationmodal.describeTheBackground"
                          : "ui.ui.avatargenerationmodal.describeTheCharacterSFaceHairBuildOutfitMood",
                  )}
                />
              </label>

              {isStickerSheet && (
                <label className="block space-y-1.5">
                  <span className="flex items-baseline justify-between gap-2 text-xs font-medium text-[var(--foreground)]">
                    {localizeUi(
                      mode === "emoji-sheet"
                        ? "ui.ui.avatargenerationmodal.emojiNames"
                        : "ui.ui.avatargenerationmodal.stickerNames",
                    )}
                    <span className="shrink-0 text-[0.625rem] font-normal text-[var(--muted-foreground)] max-sm:text-[13px]">
                      {localizeUi("ui.ui.avatargenerationmodal.sheetGridSummary", {
                        count: sheetNames.length,
                        cols: sheetGrid.cols,
                        rows: sheetGrid.rows,
                      })}
                    </span>
                  </span>
                  <Input
                    type="text"
                    value={stickerNames[mode]}
                    onChange={(event) => {
                      const value = event.target.value;
                      setStickerNames((prev) => ({ ...prev, [mode]: value }));
                    }}
                    disabled={generating || saving}
                    className="h-9 w-full rounded-lg px-3 py-0 text-xs max-sm:min-h-11 max-sm:text-base [@media(pointer:coarse)]:min-h-11"
                    placeholder={mode === "emoji-sheet" ? DEFAULT_EMOJI_NAMES : DEFAULT_STICKER_NAMES}
                  />
                </label>
              )}

              {fullPrompt ? (
                <div className="space-y-1.5" data-avatar-generation-full-prompt="">
                  <div className="flex items-center gap-1">
                    <label
                      htmlFor="avatar-generation-full-prompt"
                      className="mr-auto text-xs font-medium text-[var(--foreground)]"
                    >
                      {localizeUi("ui.ui.avatargenerationmodal.fullPrompt")}
                    </label>
                    <button
                      type="button"
                      onClick={() => void openFullPrompt()}
                      disabled={fullPromptLoading || generating || saving}
                      title={localizeUi("ui.ui.avatargenerationmodal.rebuildFullPromptHint")}
                      className="inline-flex min-h-7 items-center gap-1 rounded-lg px-2 text-[0.6875rem] text-[var(--muted-foreground)] transition-colors disabled:opacity-50 max-sm:min-h-11 max-sm:text-[13px] [@media(hover:hover)]:hover:text-[var(--foreground)]"
                    >
                      {fullPromptLoading ? <Spinner size="sm" /> : <RotateCcw size="0.75rem" />}
                      {localizeUi("ui.ui.avatargenerationmodal.rebuildFullPrompt")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setFullPrompt(null)}
                      disabled={generating || saving}
                      aria-label={localizeUi("ui.ui.avatargenerationmodal.stopEditingFullPrompt")}
                      title={localizeUi("ui.ui.avatargenerationmodal.stopEditingFullPrompt")}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--muted-foreground)] transition-colors disabled:opacity-50 max-sm:h-11 max-sm:w-11 [@media(hover:hover)]:hover:text-[var(--foreground)]"
                    >
                      <X size="0.875rem" />
                    </button>
                  </div>
                  <textarea
                    id="avatar-generation-full-prompt"
                    value={fullPrompt.prompt}
                    onChange={(event) => {
                      const value = event.target.value;
                      setFullPrompt((current) => (current ? { ...current, prompt: value } : current));
                    }}
                    disabled={generating || saving}
                    rows={9}
                    className="w-full resize-y rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs max-sm:text-base leading-relaxed text-[var(--foreground)] outline-none ring-1 ring-[var(--primary)]/30 transition-all focus:ring-[var(--primary)]/50"
                  />
                  <p className="text-[0.625rem] leading-relaxed text-[var(--muted-foreground)] max-sm:text-[13px]">
                    {localizeUi("ui.ui.avatargenerationmodal.fullPromptHint")}
                  </p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void openFullPrompt()}
                  disabled={!effectiveConnectionId || fullPromptLoading || generating || saving}
                  className="inline-flex min-h-8 items-center gap-1.5 self-start rounded-lg px-1 text-[0.6875rem] text-[var(--muted-foreground)] transition-colors disabled:opacity-50 max-sm:min-h-11 max-sm:text-[13px] [@media(hover:hover)]:hover:text-[var(--foreground)]"
                >
                  {fullPromptLoading ? <Spinner size="sm" /> : <PencilLine size="0.75rem" />}
                  {localizeUi("ui.ui.avatargenerationmodal.editFullPrompt")}
                </button>
              )}

              {isCharacterSheet && neutralFullBodyReferenceUrl && (
                <label className="flex items-center gap-3 rounded-lg bg-[var(--secondary)]/60 p-2.5 text-xs text-[var(--foreground)] ring-1 ring-[var(--border)]/60">
                  <Checkbox
                    checked={useNeutralFullBodyReference}
                    onChange={(event) => setUseNeutralFullBodyReference(event.target.checked)}
                    disabled={generating || saving}
                    className="accent-[var(--primary)]"
                  />
                  <img
                    src={neutralFullBodyReferenceUrl}
                    alt=""
                    className="h-14 w-10 rounded-lg object-contain ring-1 ring-[var(--border)]"
                  />
                  <span className="min-w-0 flex-1">
                    {localizeUi("ui.ui.avatargenerationmodal.useNeutralFullBodyAsReference")}
                  </span>
                </label>
              )}

              {defaultAvatarUrl && !isBackground && (
                <label className="flex items-center gap-3 rounded-lg bg-[var(--secondary)]/60 p-2.5 text-xs text-[var(--foreground)] ring-1 ring-[var(--border)]/60">
                  <Checkbox
                    checked={likeness.avatarTicked}
                    onChange={(event) => likeness.setAvatarTicked(event.target.checked)}
                    className="accent-[var(--primary)]"
                  />
                  <img
                    src={defaultAvatarUrl}
                    alt={localizeUi(
                      isCover
                        ? "ui.ui.avatargenerationmodal.currentCoverReference"
                        : "ui.ui.avatargenerationmodal.currentAvatarReference",
                    )}
                    className="h-10 w-10 rounded-lg object-cover ring-1 ring-[var(--border)]"
                  />
                  <span className="min-w-0 flex-1">
                    {localizeUi(
                      isCover
                        ? "ui.ui.avatargenerationmodal.useCurrentCoverAsAReference"
                        : isCharacterSheet || isStickerSheet
                          ? "ui.ui.avatargenerationmodal.useCurrentAvatarAsLikenessReference"
                          : "ui.ui.avatargenerationmodal.useCurrentAvatarAsAReference",
                    )}
                  </span>
                </label>
              )}

              {offeredSheet && (
                <CharacterSheetReferenceRow
                  sheet={offeredSheet}
                  checked={likeness.sheetTicked}
                  unsupported={sheetUnsupported}
                  onChange={likeness.setSheetTicked}
                />
              )}
            </div>

            <div className="flex flex-col gap-3">
              <div
                className={cn(
                  "relative overflow-hidden rounded-xl bg-[var(--secondary)] ring-1 ring-[var(--border)]",
                  // A full-body picture is tall: a square crop would cut off the outfit it is for.
                  isWide ? "aspect-video" : isOutfit ? "aspect-[2/3]" : "aspect-square",
                )}
              >
                {previewSrc ? (
                  <img
                    src={previewSrc}
                    alt={previewAlt}
                    className={cn(
                      "h-full w-full",
                      generatedAvatar && (isCharacterSheet || isStickerSheet || isOutfit)
                        ? "object-contain"
                        : "object-cover",
                      !generatedAvatar && "opacity-80",
                    )}
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-[var(--muted-foreground)]">
                    <ImagePlus size="1.75rem" />
                    <span className="text-xs">{localizeUi("ui.ui.avatargenerationmodal.noPreviewYet")}</span>
                  </div>
                )}
              </div>
              {generatedPrompt && (
                <p className="line-clamp-4 text-[0.625rem] max-sm:text-[13px] leading-relaxed text-[var(--muted-foreground)]">
                  {generatedPrompt}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-[0.625rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
              {canvasWidth}
              {localizeUi("ui.panels.imagedimensionrow.x")}
              {canvasHeight}{" "}
              {localizeUi(
                isCover
                  ? "ui.ui.avatargenerationmodal.coverCanvas"
                  : isCharacterSheet
                    ? "ui.ui.avatargenerationmodal.characterSheetCanvas"
                    : isBackground
                      ? "ui.ui.avatargenerationmodal.backgroundCanvas"
                      : isStickerSheet
                        ? "ui.ui.avatargenerationmodal.stickerSheetCanvas"
                        : "ui.ui.avatargenerationmodal.portraitCanvas",
              )}
            </span>
          </div>

          {isStickerSheet && generatedAvatar && (
            <GallerySheetCells
              state={sheetCells}
              kind={mode === "emoji-sheet" ? "emoji" : "sticker"}
              disabled={generating || saving}
            />
          )}
        </div>
      </Modal>

      <ImagePromptReviewModal
        open={reviewItems.length > 0}
        items={reviewItems}
        isSubmitting={reviewSubmitting}
        onCancel={() => closePromptReview(null)}
        onConfirm={(overrides) => closePromptReview(overrides)}
      />
    </>
  );
}
