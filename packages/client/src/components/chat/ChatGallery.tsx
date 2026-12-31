// ──────────────────────────────────────────────
// Chat Gallery — Image grid for per-chat generated images
// ──────────────────────────────────────────────
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Camera,
  Image,
  ImagePlus,
  Paintbrush,
  Trash2,
  UserPlus,
  X,
  Download,
  Sparkles,
  Pin,
  Images,
  Search,
  Film,
  PanelsTopLeft,
  Copy,
  Check,
  Bot,
  ChevronDown,
  MoreHorizontal,
} from "lucide-react";
import {
  useChatAssetSearch,
  useDeleteSceneVideo,
  useGalleryImages,
  useSceneVideos,
  useUploadGalleryImage,
  useDeleteGalleryImage,
  useTagGalleryImage,
  useAssignGalleryImage,
  galleryKeys,
  type ChatImage,
  type GalleryAssignTarget,
} from "../../hooks/use-gallery";
import { CustomEmojiTagButton } from "../ui/CustomEmojiTagButton";
import { GalleryDescribeButton } from "../ui/GalleryDescribeButton";
import { useSaveGalleryDescription } from "../../hooks/use-gallery-descriptions";
import { useDismiss } from "../../hooks/use-dismiss";
import { useDebouncedValue } from "../../hooks/use-debounced-value";
import { flattenPaginatedItems } from "../../lib/list-pagination";
import { PanelVirtualList } from "../panels/PanelVirtualList";
import { ContextMenu } from "../ui/ContextMenu";
import {
  groupChatImageVariants,
  BACKGROUND_THUMBNAIL_WIDTH,
  CHAT_IMAGE_PREVIEW_WIDTH,
  chatAssetKindLabel,
  chatGalleryImageId,
  type ChatAssetBrowserItem,
  type GeneratedSceneVideo,
} from "@marinara-engine/shared";
import { ChatImageDeleteDialog } from "./ChatImageDeleteDialog";
import { ChatImagePreview } from "./ChatImagePreview";
import { GalleryJobProgress } from "./GalleryJobProgress";
import { useGalleryStore } from "../../stores/gallery.store";
import { toast } from "sonner";
import { toastError } from "../../lib/error-text";
import { ImageUploadDropzone } from "../ui/ImageUploadDropzone";
import { buildCardAssetMarkdown, dispatchCardAssetInsert } from "../../lib/card-asset-links";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { cn, copyToClipboard } from "../../lib/utils";
import type { ConversationSelfieRequest } from "../../lib/selfie-command-args";
import { downloadUrlToDevice, shouldUseIosImageShare } from "../../lib/file-download";
import { videoPreview } from "../../lib/video-preview";
import {
  ChatImageLightbox,
  ChatVideoLightbox,
  getChatImageDownloadName,
  getSceneVideoDownloadName,
} from "./ChatImageLightbox";
import { useTranslation as useUiTranslation } from "react-i18next";
import { SearchInput } from "../ui/SearchInput";
import { Select } from "../ui/Select";
import { Spinner } from "../ui/Spinner";
import { Tabs } from "../ui/Tabs";

interface ChatGalleryProps {
  chatId: string;
  mode?: string;
  /** Manually trigger the Illustrator agent */
  onIllustrate?: () => void | Promise<boolean | void>;
  illustrateAgents?: Array<{ id: string; name: string }>;
  onIllustrateWithAgent?: (agentType: string) => void | Promise<void>;
  /** Generate an on-demand Conversation selfie. */
  onGenerateSelfie?: (request?: ConversationSelfieRequest) => void | Promise<void>;
  selfieCharacters?: Array<{ id: string; name: string }>;
  /** Run Illustrator in its background prompt mode. */
  onGenerateBackground?: () => void | Promise<void>;
  /** Generate a storyboard for the latest completed Game Mode GM turn. */
  onGenerateStoryboard?: () => void | Promise<void>;
  /** Show the latest Game Mode storyboard viewer. */
  onViewStoryboard?: () => void;
  /** Generate a scene video from the latest illustration, or a Conversation character's video message. */
  onGenerateVideo?: (characterId?: string) => void | Promise<void>;
  /** Generate a scene video from a specific gallery illustration. */
  /** In Conversation, `characterId` is the character picked to send it. */
  onAnimateImage?: (image: ChatImage, characterId?: string) => void | Promise<void>;
  /** The chat's characters and persona: "Add to gallery" puts a picture in theirs, label included. */
  assignTargets?: GalleryAssignTarget[];
  /**
   * Set when the Illustrator agent isn't installed: Illustrate and Background show greyed out with the reason,
   * and this opens the agent catalog at Illustrator.
   */
  onGetIllustrator?: () => void;
}

/** The root font size in pixels, so the gallery grid scales with the UI font. */
const floatRemPx = () =>
  typeof document === "undefined" ? 16 : parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
const EMPTY_SCENE_VIDEOS: GeneratedSceneVideo[] = [];
type GalleryTab = "images" | "videos";

function getAssetMeta(asset: ChatAssetBrowserItem) {
  const details = [asset.ownerName, chatAssetKindLabel(asset.kind)];
  if (asset.width && asset.height) details.push(`${asset.width} x ${asset.height}`);
  return details.join(" | ");
}

/**
 * Search results per row, as `grid-cols-2 @md:grid-cols-3` laid them out: three once the drawer's container (the
 * nearest `@container`) is 28rem wide inside its padding.
 */
function searchResultColumns(results: HTMLElement | null): number {
  let container = results?.parentElement ?? null;
  while (container && getComputedStyle(container).containerType === "normal") container = container.parentElement;
  if (!container) return 2;
  const style = getComputedStyle(container);
  const width = container.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  return width >= 28 * floatRemPx() ? 3 : 2;
}

export function ChatGallery({
  chatId,
  mode,
  onIllustrate,
  illustrateAgents = [],
  onIllustrateWithAgent,
  onGenerateSelfie,
  selfieCharacters = [],
  onGenerateBackground,
  onGenerateStoryboard,
  onViewStoryboard,
  onGenerateVideo,
  onAnimateImage,
  assignTargets = [],
  onGetIllustrator,
}: ChatGalleryProps) {
  const { t: localizeUi } = useUiTranslation();
  const illustratorHintId = useId();
  const { data: allImages, isLoading } = useGalleryImages(chatId);
  const stacks = useMemo(() => groupChatImageVariants(allImages ?? []), [allImages]);
  const images = useMemo(() => stacks.map((stack) => stack.selected), [stacks]);
  const versionCounts = useMemo(
    () => new Map(stacks.map((stack) => [stack.selected.id, stack.versions.length])),
    [stacks],
  );
  const sceneVideosEnabled = mode === "game" || mode === "roleplay" || mode === "conversation";
  const sceneVideosQuery = useSceneVideos(chatId, sceneVideosEnabled);
  const sceneVideos = sceneVideosEnabled ? (sceneVideosQuery.data ?? EMPTY_SCENE_VIDEOS) : EMPTY_SCENE_VIDEOS;
  const upload = useUploadGalleryImage(chatId);
  const remove = useDeleteGalleryImage(chatId);
  const tagImage = useTagGalleryImage(chatId);
  const saveDescription = useSaveGalleryDescription({ scope: "chat", ownerId: chatId }, galleryKeys.chat(chatId));
  const assignImage = useAssignGalleryImage(chatId);
  const [assignMenu, setAssignMenu] = useState<{ image: ChatImage; x: number; y: number } | null>(null);
  const [imageMenu, setImageMenu] = useState<{ image: ChatImage; x: number; y: number } | null>(null);
  const deleteVideo = useDeleteSceneVideo(chatId);
  const [lightbox, setLightbox] = useState<ChatImage | null>(null);
  const [videoLightbox, setVideoLightbox] = useState<GeneratedSceneVideo | null>(null);
  const [selectingImages, setSelectingImages] = useState(false);
  const [selectedImageIds, setSelectedImageIds] = useState<Set<string>>(() => new Set());
  const [batchOperationPending, setBatchOperationPending] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingVideoId, setDeletingVideoId] = useState<string | null>(null);
  const [assetSearch, setAssetSearch] = useState("");
  const [activeTab, setActiveTab] = useState<GalleryTab>("images");
  const [selectedSelfieCharacterId, setSelectedSelfieCharacterId] = useState("");
  const [illustrateMenuOpen, setIllustrateMenuOpen] = useState(false);
  const illustrateMenuRef = useRef<HTMLDivElement | null>(null);
  const batchOperationPendingRef = useRef(false);
  const previousAssetSearchRef = useRef(assetSearch);
  const isIllustrating = useGalleryStore((s) => s.illustratingChatIds.has(chatId));
  const isGeneratingSelfie = useGalleryStore((s) => s.selfieGeneratingChatIds.has(chatId));
  const isGeneratingVideo = useGalleryStore((s) => s.videoGeneratingChatIds.has(chatId));
  const isGeneratingBackground = useGalleryStore((s) => s.backgroundGeneratingChatIds.has(chatId));
  const isGeneratingStoryboard = useGalleryStore((s) => s.storyboardGeneratingChatIds.has(chatId));
  const pinImage = useGalleryStore((s) => s.pinImage);
  const pinVideo = useGalleryStore((s) => s.pinVideo);
  const unpinImage = useGalleryStore((s) => s.unpinImage);
  const setChatIllustrating = useGalleryStore((s) => s.setChatIllustrating);
  const setChatGeneratingSelfie = useGalleryStore((s) => s.setChatGeneratingSelfie);
  const setChatGeneratingVideo = useGalleryStore((s) => s.setChatGeneratingVideo);
  const setChatGeneratingBackground = useGalleryStore((s) => s.setChatGeneratingBackground);
  const setChatGeneratingStoryboard = useGalleryStore((s) => s.setChatGeneratingStoryboard);
  const assetSearchActive = assetSearch.trim().length > 0;
  const debouncedAssetSearch = useDebouncedValue(assetSearch.trim(), 300);
  const assetSearchQuery = useChatAssetSearch(chatId, assetSearchActive ? debouncedAssetSearch : "");
  const deleteImage = allImages?.find((image) => image.id === confirmDeleteId);
  const deleteStack = stacks.find((stack) => stack.versions.some((image) => image.id === confirmDeleteId));
  const filteredAssets = useMemo(
    () => (assetSearchActive ? flattenPaginatedItems(assetSearchQuery.data?.pages) : []),
    [assetSearchActive, assetSearchQuery.data],
  );
  const firstAssetPage = assetSearchActive ? assetSearchQuery.data?.pages[0] : undefined;
  const searchResultsRef = useRef<HTMLElement | null>(null);
  const selectedImages = useMemo(
    () => images?.filter((image) => selectedImageIds.has(image.id)) ?? [],
    [images, selectedImageIds],
  );
  // Every match's chat pictures come with the first page, so Select all and the count cover pages not loaded yet.
  const selectableImageIds = useMemo(() => {
    if (!assetSearchActive) return images?.map((image) => image.id) ?? [];
    const availableIds = new Set(images?.map((image) => image.id) ?? []);
    return firstAssetPage?.chatImageIds.filter((imageId) => availableIds.has(imageId)) ?? [];
  }, [assetSearchActive, firstAssetPage, images]);
  const displayedAssets = useMemo(
    () =>
      selectingImages ? filteredAssets.filter((asset) => chatGalleryImageId(asset, chatId) !== null) : filteredAssets,
    [chatId, filteredAssets, selectingImages],
  );
  const assetResultCount = selectingImages ? (firstAssetPage?.chatImageIds.length ?? 0) : (firstAssetPage?.total ?? 0);
  // The last results stay up while the typed search loads, unless they were empty: then it shows as loading, not as
  // "No matching images" for a search that has not run yet.
  const assetSearchSettled = debouncedAssetSearch === assetSearch.trim() && !assetSearchQuery.isPlaceholderData;
  const assetsLoading =
    !assetSearchQuery.isError && (!assetSearchQuery.data || (!assetSearchSettled && assetResultCount === 0));

  const leaveImageSelection = useCallback(() => {
    setSelectingImages(false);
    setSelectedImageIds(new Set());
  }, []);

  const toggleImageSelection = useCallback((imageId: string) => {
    setSelectedImageIds((current) => {
      const next = new Set(current);
      if (next.has(imageId)) next.delete(imageId);
      else next.add(imageId);
      return next;
    });
  }, []);

  useEffect(() => {
    setSelectingImages(false);
    setSelectedImageIds(new Set());
    setAssetSearch("");
  }, [chatId]);

  useEffect(() => {
    const availableIds = new Set(images?.map((image) => image.id) ?? []);
    setSelectedImageIds((current) => {
      const next = new Set([...current].filter((id) => availableIds.has(id)));
      return next.size === current.size ? current : next;
    });
  }, [images]);

  useEffect(() => {
    if (previousAssetSearchRef.current === assetSearch) return;
    previousAssetSearchRef.current = assetSearch;
    if (selectingImages) setSelectedImageIds(new Set());
  }, [assetSearch, selectingImages]);
  useDismiss(illustrateMenuRef, illustrateMenuOpen, () => setIllustrateMenuOpen(false));

  useEffect(() => {
    if (selfieCharacters.length === 0) {
      if (selectedSelfieCharacterId) setSelectedSelfieCharacterId("");
      return;
    }
    if (
      !selectedSelfieCharacterId ||
      !selfieCharacters.some((character) => character.id === selectedSelfieCharacterId)
    ) {
      setSelectedSelfieCharacterId(selfieCharacters[0]!.id);
    }
  }, [selectedSelfieCharacterId, selfieCharacters]);

  const handleUpload = useCallback(
    (files: File[]) => {
      if (files.length === 0) return;
      upload.mutate(files);
    },
    [upload],
  );

  const handleDownloadImage = useCallback(
    async (image: ChatImage) => {
      if (shouldUseIosImageShare()) {
        setLightbox(image);
        return;
      }
      try {
        await downloadUrlToDevice(image.url, getChatImageDownloadName(image));
      } catch {
        toast.error(localizeUi("ui.chat.chatgallery.downloadFailed"));
      }
    },
    [localizeUi],
  );

  const handleBatchDownload = useCallback(async () => {
    if (selectedImages.length === 0 || batchOperationPendingRef.current) return;
    batchOperationPendingRef.current = true;
    setBatchOperationPending(true);
    try {
      if (
        !(await showConfirmDialog({
          title: localizeUi("ui.gallery.batch.downloadTitle"),
          message: localizeUi("ui.gallery.batch.downloadMessage", { count: selectedImages.length }),
          confirmLabel: localizeUi("ui.gallery.batch.download"),
        }))
      ) {
        return;
      }

      let failedDownloads = 0;
      for (const image of selectedImages) {
        try {
          await downloadUrlToDevice(image.url, getChatImageDownloadName(image));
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
      } else {
        toast.success(localizeUi("ui.gallery.batch.downloadStarted", { count: selectedImages.length }));
      }
      leaveImageSelection();
    } finally {
      batchOperationPendingRef.current = false;
      setBatchOperationPending(false);
    }
  }, [leaveImageSelection, localizeUi, selectedImages]);

  const handleBatchDelete = useCallback(async () => {
    if (selectedImages.length === 0 || batchOperationPendingRef.current) return;
    batchOperationPendingRef.current = true;
    setBatchOperationPending(true);
    try {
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

      let failedDeletes = 0;
      for (const image of selectedImages) {
        const wasPinned = useGalleryStore.getState().pinnedImages.some((item) => item.id === image.id);
        unpinImage(image.id);
        try {
          await remove.mutateAsync({ imageId: image.id, chatId: image.chatId });
        } catch {
          failedDeletes += 1;
          if (wasPinned) pinImage({ ...image, chatId });
        }
      }

      if (lightbox && selectedImageIds.has(lightbox.id)) setLightbox(null);
      if (failedDeletes > 0) {
        toast.error(
          localizeUi("ui.gallery.batch.deletePartial", {
            completed: selectedImages.length - failedDeletes,
            count: selectedImages.length,
            failed: failedDeletes,
          }),
        );
      } else {
        toast.success(localizeUi("ui.gallery.batch.deleted", { count: selectedImages.length }));
      }
      leaveImageSelection();
    } finally {
      batchOperationPendingRef.current = false;
      setBatchOperationPending(false);
    }
  }, [
    chatId,
    leaveImageSelection,
    lightbox,
    localizeUi,
    pinImage,
    remove,
    selectedImageIds,
    selectedImages,
    unpinImage,
  ]);

  const handleIllustrate = async (agentType?: string) => {
    const illustrate = agentType ? () => onIllustrateWithAgent?.(agentType) : onIllustrate;
    if (!illustrate || useGalleryStore.getState().illustratingChatIds.has(chatId)) return;

    setIllustrateMenuOpen(false);
    setChatIllustrating(chatId, true);
    try {
      await illustrate();
    } catch (error) {
      toastError(error, localizeUi("ui.chat.chatgallery.imageGenerationFailed"));
    } finally {
      setChatIllustrating(chatId, false);
    }
  };

  const handleGenerateSelfie = async () => {
    if (!onGenerateSelfie || useGalleryStore.getState().selfieGeneratingChatIds.has(chatId)) return;

    const characterId = selfieCharacters.length > 1 ? selectedSelfieCharacterId : selfieCharacters[0]?.id;
    setChatGeneratingSelfie(chatId, true);
    try {
      await onGenerateSelfie({ characterId });
      toast.success(localizeUi("ui.chat.chatgallery.selfieGenerated"));
    } catch (error) {
      toastError(error, localizeUi("ui.chat.chatgallery.selfieGenerationFailed"));
    } finally {
      setChatGeneratingSelfie(chatId, false);
    }
  };

  const handleGenerateBackground = async () => {
    if (!onGenerateBackground || useGalleryStore.getState().backgroundGeneratingChatIds.has(chatId)) return;

    setChatGeneratingBackground(chatId, true);
    try {
      await onGenerateBackground();
    } catch (error) {
      toastError(error, localizeUi("ui.chat.chatgallery.backgroundGenerationFailed"));
    } finally {
      setChatGeneratingBackground(chatId, false);
    }
  };

  const handleGenerateVideo = async () => {
    if (!sceneVideosEnabled || !onGenerateVideo || useGalleryStore.getState().videoGeneratingChatIds.has(chatId)) {
      return;
    }

    setChatGeneratingVideo(chatId, true);
    try {
      // In Conversation the clip is a video message from the character picked for selfies.
      await onGenerateVideo(selfieCharacters.length > 1 ? selectedSelfieCharacterId : selfieCharacters[0]?.id);
      await sceneVideosQuery.refetch();
    } catch (error) {
      toastError(error, localizeUi("ui.chat.chatgallery.videoGenerationFailed"));
    } finally {
      setChatGeneratingVideo(chatId, false);
    }
  };

  const handleGenerateStoryboard = async () => {
    if (!onGenerateStoryboard || useGalleryStore.getState().storyboardGeneratingChatIds.has(chatId)) return;

    setChatGeneratingStoryboard(chatId, true);
    try {
      await onGenerateStoryboard();
    } catch (error) {
      toastError(error, localizeUi("ui.chat.chatgallery.storyboardGenerationFailed"));
    } finally {
      setChatGeneratingStoryboard(chatId, false);
    }
  };

  const handleAnimateImage = async (image: ChatImage) => {
    if (!sceneVideosEnabled || !onAnimateImage || useGalleryStore.getState().videoGeneratingChatIds.has(chatId)) {
      return;
    }

    setChatGeneratingVideo(chatId, true);
    try {
      await onAnimateImage(image, selfieCharacters.length > 1 ? selectedSelfieCharacterId : selfieCharacters[0]?.id);
      await sceneVideosQuery.refetch();
    } catch (error) {
      toastError(error, localizeUi("ui.chat.chatgallery.videoGenerationFailed"));
    } finally {
      setChatGeneratingVideo(chatId, false);
    }
  };

  const handlePinImage = useCallback(
    (image: ChatImage) => {
      pinImage({ ...image, chatId });
    },
    [chatId, pinImage],
  );

  const handleCopyPrompt = useCallback(
    async (image: ChatImage) => {
      const prompt = image.prompt.trim();
      if (!prompt) return;

      const ok = await copyToClipboard(prompt);
      if (!ok) {
        toast.error(localizeUi("ui.chat.chatgallery.couldNotCopyPrompt"));
        return;
      }

      toast.success(localizeUi("ui.chat.chatgallery.promptCopied"));
    },
    [localizeUi],
  );

  const handlePinVideo = useCallback(
    (video: GeneratedSceneVideo) => {
      if (!sceneVideosEnabled) return;
      pinVideo({ ...video, chatId });
    },
    [chatId, pinVideo, sceneVideosEnabled],
  );

  const handleDeleteVideo = useCallback(
    async (video: GeneratedSceneVideo) => {
      if (!sceneVideosEnabled) return;
      if (
        !(await showConfirmDialog({
          title: localizeUi("ui.chat.chatgallery.deleteSceneVideo"),
          message: localizeUi("ui.chat.chatgallery.deleteThisVideo"),
          confirmLabel: localizeUi("lorebook.editor.batch.delete"),
          tone: "destructive",
        }))
      ) {
        return;
      }

      const wasPinned = useGalleryStore.getState().pinnedImages.some((item) => item.id === video.id);
      unpinImage(video.id);
      if (videoLightbox?.id === video.id) setVideoLightbox(null);
      setDeletingVideoId(video.id);
      try {
        await deleteVideo.mutateAsync(video.id);
        toast.success(localizeUi("ui.chat.chatgallery.videoDeleted"));
      } catch (error) {
        if (wasPinned) pinVideo({ ...video, chatId });
        toastError(error, localizeUi("ui.chat.chatgallery.failedToDeleteVideo"));
      } finally {
        setDeletingVideoId(null);
      }
    },
    [chatId, deleteVideo, localizeUi, pinVideo, sceneVideosEnabled, unpinImage, videoLightbox?.id],
  );

  const handleInsertAsset = useCallback(
    (asset: ChatAssetBrowserItem) => {
      const label = asset.prompt.trim() || asset.name;
      dispatchCardAssetInsert(buildCardAssetMarkdown(label, asset.cardUrl), chatId);
      toast.success(localizeUi("ui.chat.chatgallery.imageLinkInserted"));
      setAssetSearch("");
    },
    [chatId, localizeUi],
  );

  const canIllustrate = Boolean(onIllustrate || (onIllustrateWithAgent && illustrateAgents.length > 0));
  // Without Illustrator the two buttons it runs stay in view, greyed out, instead of vanishing.
  const illustratorMissing = Boolean(onGetIllustrator) && !canIllustrate && !onGenerateBackground;
  const actionCount = [
    canIllustrate || illustratorMissing,
    onGenerateSelfie,
    onGenerateStoryboard,
    sceneVideosEnabled && onGenerateVideo,
    onGenerateBackground || illustratorMissing,
  ].filter(Boolean).length;
  const actionGridClass =
    actionCount >= 4
      ? "grid grid-cols-2 gap-2"
      : actionCount === 3
        ? "grid grid-cols-3 gap-2"
        : actionCount === 2
          ? "grid grid-cols-2 gap-2"
          : "grid gap-2";
  const hasImages = images.length > 0;
  // gap-2, in pixels for the virtual lists.
  const galleryGap = floatRemPx() / 2;
  const hasVideos = sceneVideos.length > 0;
  const imageCount = images?.length ?? 0;
  const videoCount = sceneVideos.length;

  useEffect(() => {
    if (!sceneVideosEnabled) {
      if (activeTab === "videos") setActiveTab("images");
      if (videoLightbox) setVideoLightbox(null);
    }
  }, [activeTab, sceneVideosEnabled, videoLightbox]);

  // Who sends a selfie or a video message: one picker, shown under Selfie, or under Video when selfies are off.
  const renderCharacterPicker = () =>
    selfieCharacters.length > 1 ? (
      <Select
        value={selectedSelfieCharacterId}
        options={selfieCharacters.map((character) => ({ value: character.id, label: character.name }))}
        onChange={setSelectedSelfieCharacterId}
        disabled={isGeneratingSelfie || isGeneratingVideo}
        className="min-w-0 rounded-lg bg-[var(--secondary)] px-2 py-1.5 text-[0.6875rem] text-[var(--foreground)] outline-none ring-1 ring-[var(--border)] focus-visible:ring-[var(--primary)]/40 disabled:cursor-wait disabled:opacity-70"
        label={localizeUi("ui.chat.chatgallery.messageCharacter")}
      />
    ) : null;

  return (
    <>
      <div className="flex flex-col gap-3">
        {(canIllustrate ||
          illustratorMissing ||
          onGenerateSelfie ||
          onGenerateStoryboard ||
          (sceneVideosEnabled && onGenerateVideo) ||
          onGenerateBackground) && (
          <div className={cn("mari-gallery-generation-actions", actionGridClass)}>
            {illustratorMissing && (
              <button
                type="button"
                disabled
                title={localizeUi("ui.chat.chatgallery.needsTheIllustratorAgent")}
                aria-describedby={illustratorHintId}
                className="flex w-full min-w-0 cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-[var(--primary)]/15 px-3 py-3 text-xs font-medium text-[var(--primary)] opacity-50"
              >
                <Paintbrush size="1rem" className="shrink-0" />
                <span className="min-w-0 truncate">{localizeUi("ui.chat.chatgallery.illustrate")}</span>
              </button>
            )}
            {canIllustrate && (
              <div ref={illustrateMenuRef} className="relative min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    if (illustrateAgents.length > 0) setIllustrateMenuOpen((current) => !current);
                    else void handleIllustrate();
                  }}
                  disabled={isIllustrating}
                  aria-busy={isIllustrating}
                  aria-haspopup={illustrateAgents.length > 0 ? "menu" : undefined}
                  aria-expanded={illustrateAgents.length > 0 ? illustrateMenuOpen : undefined}
                  className="flex w-full min-w-0 items-center justify-center gap-2 rounded-xl bg-[var(--primary)]/15 px-3 py-3 text-xs font-medium text-[var(--primary)] transition-all hover:bg-[var(--primary)]/25 disabled:cursor-wait disabled:opacity-75"
                >
                  {isIllustrating ? (
                    <Spinner size="md" className="shrink-0" />
                  ) : (
                    <Paintbrush size="1rem" className="shrink-0" />
                  )}
                  <span className="min-w-0 truncate">
                    {isIllustrating
                      ? localizeUi("ui.chat.summarypopover.generating")
                      : localizeUi("ui.chat.chatgallery.illustrate")}
                  </span>
                  {illustrateAgents.length > 0 && !isIllustrating ? (
                    <ChevronDown size="0.875rem" className="shrink-0 max-md:absolute max-md:right-1 max-md:top-1" />
                  ) : null}
                </button>
                {illustrateMenuOpen && (
                  <div
                    role="menu"
                    aria-label={localizeUi("ui.chat.chatgallery.chooseImageAgent")}
                    className="mari-menu absolute left-0 top-full z-30 mt-1.5 w-full min-w-52 overflow-hidden p-1.5"
                  >
                    {onIllustrate ? (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleIllustrate()}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-foreground/[0.06]"
                      >
                        <Paintbrush size="0.875rem" className="shrink-0 text-[var(--primary)]" />
                        <span className="truncate">{localizeUi("ui.chat.chatgallery.baseIllustrator")}</span>
                      </button>
                    ) : null}
                    {illustrateAgents.map((agent) => (
                      <button
                        key={agent.id}
                        type="button"
                        role="menuitem"
                        onClick={() => void handleIllustrate(agent.id)}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-foreground/[0.06]"
                      >
                        <Bot size="0.875rem" className="shrink-0 text-[var(--primary)]" />
                        <span className="truncate">{agent.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {onGenerateSelfie && (
              <div className="flex min-w-0 flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleGenerateSelfie()}
                  disabled={isGeneratingSelfie}
                  aria-busy={isGeneratingSelfie}
                  className="flex w-full min-w-0 items-center justify-center gap-2 rounded-xl bg-[var(--primary)]/15 px-3 py-3 text-xs font-medium text-[var(--primary)] transition-all hover:bg-[var(--primary)]/25 disabled:cursor-wait disabled:opacity-75"
                >
                  {isGeneratingSelfie ? (
                    <Spinner size="md" className="shrink-0" />
                  ) : (
                    <Camera size="1rem" className="shrink-0" />
                  )}
                  <span className="min-w-0 truncate">
                    {isGeneratingSelfie
                      ? localizeUi("ui.chat.summarypopover.generating")
                      : localizeUi("ui.chat.chatgallery.selfie")}
                  </span>
                </button>
                {renderCharacterPicker()}
              </div>
            )}
            {onGenerateStoryboard && (
              <button
                type="button"
                onClick={() => void handleGenerateStoryboard()}
                disabled={isGeneratingStoryboard}
                aria-busy={isGeneratingStoryboard}
                className="flex w-full min-w-0 items-center justify-center gap-2 rounded-xl bg-[var(--primary)]/15 px-3 py-3 text-xs font-medium text-[var(--primary)] transition-all hover:bg-[var(--primary)]/25 disabled:cursor-wait disabled:opacity-75"
              >
                {isGeneratingStoryboard ? (
                  <Spinner size="md" className="shrink-0" />
                ) : (
                  <PanelsTopLeft size="1rem" className="shrink-0" />
                )}
                <span className="min-w-0 truncate">
                  {isGeneratingStoryboard
                    ? localizeUi("ui.chat.chatgallery.creating")
                    : localizeUi("ui.chat.chatgallery.createStoryboard")}
                </span>
              </button>
            )}
            {sceneVideosEnabled && onGenerateVideo && (
              <div className="flex min-w-0 flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleGenerateVideo()}
                  disabled={isGeneratingVideo}
                  aria-busy={isGeneratingVideo}
                  className="flex w-full min-w-0 items-center justify-center gap-2 rounded-xl bg-[var(--primary)]/15 px-3 py-3 text-xs font-medium text-[var(--primary)] transition-all hover:bg-[var(--primary)]/25 disabled:cursor-wait disabled:opacity-75"
                >
                  {isGeneratingVideo ? (
                    <Spinner size="md" className="shrink-0" />
                  ) : (
                    <Film size="1rem" className="shrink-0" />
                  )}
                  <span className="min-w-0 truncate">
                    {isGeneratingVideo
                      ? localizeUi("ui.chat.summarypopover.generating")
                      : localizeUi("ui.chat.chatgallery.video")}
                  </span>
                </button>
                {/* With Selfie hidden (selfies off), the picker for who sends the video sits under Video instead. */}
                {!onGenerateSelfie && mode === "conversation" && renderCharacterPicker()}
              </div>
            )}
            {illustratorMissing && (
              <button
                type="button"
                disabled
                title={localizeUi("ui.chat.chatgallery.needsTheIllustratorAgent")}
                aria-describedby={illustratorHintId}
                className="flex w-full min-w-0 cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-[var(--primary)]/15 px-3 py-3 text-xs font-medium text-[var(--primary)] opacity-50"
              >
                <Image size="1rem" className="shrink-0" />
                <span className="min-w-0 truncate">{localizeUi("ui.chat.chatgallery.background")}</span>
              </button>
            )}
            {onGenerateBackground && (
              <button
                type="button"
                onClick={() => void handleGenerateBackground()}
                disabled={isGeneratingBackground}
                aria-busy={isGeneratingBackground}
                className="flex w-full min-w-0 items-center justify-center gap-2 rounded-xl bg-[var(--primary)]/15 px-3 py-3 text-xs font-medium text-[var(--primary)] transition-all hover:bg-[var(--primary)]/25 disabled:cursor-wait disabled:opacity-75"
              >
                {isGeneratingBackground ? (
                  <Spinner size="md" className="shrink-0" />
                ) : (
                  <Image size="1rem" className="shrink-0" />
                )}
                <span className="min-w-0 truncate">
                  {isGeneratingBackground
                    ? localizeUi("ui.chat.summarypopover.generating")
                    : localizeUi("ui.chat.chatgallery.background")}
                </span>
              </button>
            )}
          </div>
        )}
        {illustratorMissing && (
          <p
            id={illustratorHintId}
            className="-mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.6875rem] text-[var(--muted-foreground)]"
          >
            <span>{localizeUi("ui.chat.chatgallery.illustrateAndBackgroundNeedTheIllustratorAgent")}</span>
            <button
              type="button"
              onClick={onGetIllustrator}
              className="rounded font-medium text-[var(--primary)] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--primary)]/60"
            >
              {localizeUi("ui.chat.chatgallery.getIllustrator")}
            </button>
          </p>
        )}

        <div className="flex flex-col gap-2 @md:flex-row @md:items-center">
          <SearchInput
            className="min-w-0 flex-1"
            value={assetSearch}
            onChange={setAssetSearch}
            label={localizeUi("ui.chat.chatgallery.searchGalleryImages")}
            placeholder={localizeUi("ui.chat.chatgallery.searchChatCharacterPersonaAndSpriteImages")}
          />
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              disabled={!images?.length}
              onClick={() => {
                if (selectingImages) leaveImageSelection();
                else {
                  setConfirmDeleteId(null);
                  setActiveTab("images");
                  setSelectingImages(true);
                }
              }}
              className="mari-editor-action inline-flex h-10 min-w-28 justify-center disabled:cursor-not-allowed disabled:opacity-50"
            >
              {selectingImages ? <X size="0.875rem" /> : <Check size="0.875rem" />}
              {localizeUi(selectingImages ? "ui.gallery.batch.cancel" : "settings.common.select")}
            </button>
          </div>
        </div>

        {selectingImages && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/60 p-2">
            <span className="px-1 text-xs font-semibold text-[var(--muted-foreground)]">
              {localizeUi("ui.gallery.batch.selected", { count: selectedImages.length })}
            </span>
            <div className="flex flex-wrap gap-2">
              {/* One way in: Select; Select all lives with the other selection actions (panel 7 p10-13). */}
              <button
                type="button"
                disabled={selectableImageIds.length === 0}
                onClick={() => setSelectedImageIds(new Set(selectableImageIds))}
                className="mari-editor-action inline-flex disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Check size="0.875rem" />
                {localizeUi("ui.gallery.batch.selectAll")}
              </button>
              <GalleryDescribeButton
                images={selectedImages}
                target={{ scope: "chat", ownerId: chatId }}
                ownerOf={(image) => (image as ChatImage).chatId ?? chatId}
                queryKey={galleryKeys.chat(chatId)}
              />
              <button
                type="button"
                disabled={selectedImages.length === 0 || batchOperationPending}
                onClick={() => void handleBatchDownload()}
                className="mari-editor-action inline-flex disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download size="0.875rem" />
                {localizeUi("ui.gallery.batch.download")}
              </button>
              <button
                type="button"
                disabled={selectedImages.length === 0 || batchOperationPending}
                onClick={() => void handleBatchDelete()}
                className="mari-editor-action inline-flex disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Trash2 size="0.875rem" />
                {localizeUi("ui.gallery.batch.delete")}
              </button>
            </div>
          </div>
        )}

        {onViewStoryboard && (
          <button
            type="button"
            onClick={onViewStoryboard}
            className="flex items-center justify-center gap-2 rounded-xl bg-[var(--secondary)] px-4 py-3 text-xs font-medium text-[var(--foreground)] transition-all hover:bg-[var(--accent)]"
          >
            <PanelsTopLeft size="1rem" />
            {localizeUi("ui.chat.chatgallery.viewStoryboard")}
          </button>
        )}

        {(isIllustrating || isGeneratingVideo || isGeneratingBackground || isGeneratingStoryboard) && (
          <GalleryJobProgress
            chatId={chatId}
            agentRun={!isGeneratingVideo && !isGeneratingStoryboard}
            message={
              isGeneratingVideo
                ? localizeUi("ui.chat.chatgallery.aiVideoGenerationIsRunningTheNewVideoWill")
                : isGeneratingStoryboard
                  ? localizeUi("ui.chat.chatgallery.storyboardGenerationIsRunningKeyframesWillAppearInThe")
                  : isGeneratingBackground
                    ? localizeUi("ui.chat.chatgallery.illustratorIsGeneratingABackgroundImageForThisScene")
                    : localizeUi("ui.chat.chatgallery.aiImageGenerationIsRunningTheNewImageWill")
            }
          />
        )}

        {assetSearchActive && (
          <section
            ref={searchResultsRef}
            className="space-y-2"
            aria-label={localizeUi("ui.chat.chatgallery.galleryImageSearchResults")}
          >
            <div className="flex items-center justify-between gap-3 text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
              <span className="flex min-w-0 items-center gap-2">
                <Images size="0.75rem" className="shrink-0" />
                <span className="truncate">{localizeUi("ui.chat.chatgallery.imageSearchResults")}</span>
              </span>
              {!assetsLoading && <span className="shrink-0">{assetResultCount}</span>}
            </div>

            {assetsLoading && (
              <div
                className="flex items-center justify-center gap-2 rounded-xl border border-[var(--border)] py-10 text-xs text-[var(--muted-foreground)]"
                role="status"
              >
                <Spinner size="md" />
                {localizeUi("ui.chat.chatgallery.searchingImages")}
              </div>
            )}

            {!assetsLoading && assetResultCount === 0 && (
              <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-[var(--border)] py-10 text-[var(--muted-foreground)]">
                <Search size="1.5rem" className="opacity-45" />
                <p className="text-xs">{localizeUi("ui.chat.chatgallery.noMatchingImages")}</p>
                <p className="max-w-[34rem] px-4 text-center text-[0.625rem] opacity-70">
                  {localizeUi("ui.chat.chatgallery.tryACharacterNamePromptDetailOrImageSource")}
                </p>
              </div>
            )}

            {!assetsLoading && assetResultCount > 0 && (
              <PanelVirtualList
                listKey="chat-gallery:search"
                count={displayedAssets.length}
                getItemKey={(index) => displayedAssets[index]!.id}
                estimateSize={220}
                gap={galleryGap}
                columns={() => searchResultColumns(searchResultsRef.current)}
                paging={{
                  hasNextPage: assetSearchQuery.hasNextPage,
                  isFetchingNextPage: assetSearchQuery.isFetchingNextPage,
                  isFetchNextPageError: assetSearchQuery.isFetchNextPageError,
                  onNearEnd: () => void assetSearchQuery.fetchNextPage(),
                }}
                renderRow={(index) => {
                  const asset = displayedAssets[index]!;
                  const imageId = chatGalleryImageId(asset, chatId);
                  const selected = imageId ? selectedImageIds.has(imageId) : false;
                  return (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => {
                        if (selectingImages && imageId) toggleImageSelection(imageId);
                        else handleInsertAsset(asset);
                      }}
                      aria-pressed={selectingImages && imageId ? selected : undefined}
                      className={cn(
                        "group relative overflow-hidden rounded-lg bg-[var(--secondary)] text-left ring-1 transition-[box-shadow,transform] duration-200 ease-out hover:-translate-y-0.5 hover:ring-[var(--primary)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]",
                        selected ? "ring-2 ring-[var(--primary)]" : "ring-[var(--border)]",
                      )}
                      aria-label={
                        selectingImages
                          ? localizeUi("ui.gallery.batch.toggleImageNamed", {
                              name: asset.prompt || asset.name,
                            })
                          : localizeUi("ui.chat.chatgallery.insertValue1", { value1: asset.name })
                      }
                    >
                      {selectingImages && imageId ? (
                        <span
                          className={cn(
                            "absolute right-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded-full border shadow-lg transition-colors",
                            selected
                              ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                              : "border-white/65 bg-black/55 text-transparent",
                          )}
                        >
                          <Check size="0.9rem" />
                        </span>
                      ) : null}
                      <ChatImagePreview
                        src={asset.url}
                        mobileWidth={BACKGROUND_THUMBNAIL_WIDTH}
                        desktopWidth={CHAT_IMAGE_PREVIEW_WIDTH}
                        alt={asset.prompt || asset.name}
                        loading="lazy"
                        decoding="async"
                        className="aspect-square w-full object-cover"
                      />
                      <span className="block space-y-1 p-2">
                        <span className="block truncate text-xs font-medium text-[var(--foreground)]">
                          {asset.prompt || asset.name}
                        </span>
                        <span className="block truncate text-[0.6875rem] text-[var(--muted-foreground)]">
                          {getAssetMeta(asset)}
                        </span>
                      </span>
                    </button>
                  );
                }}
              />
            )}
          </section>
        )}

        <Tabs
          variant="pill"
          className={cn(assetSearchActive && "hidden")}
          label={localizeUi("ui.chat.chatgallery.galleryMediaType")}
          value={activeTab}
          onChange={(id) => {
            if (id === "videos") leaveImageSelection();
            setActiveTab(id);
          }}
          items={[
            {
              id: "images",
              label: localizeUi("ui.panels.connectiondefaultssection.images"),
              icon: <Image size="0.875rem" />,
              count: imageCount,
            },
            {
              id: "videos",
              label: localizeUi("ui.panels.connectiondefaultssection.videos"),
              icon: <Film size="0.875rem" />,
              count: videoCount,
              disabled: !sceneVideosEnabled,
            },
          ]}
        />

        {!assetSearchActive && activeTab === "images" && (
          <>
            <ImageUploadDropzone
              label={localizeUi("ui.chat.chatgallery.uploadImages")}
              pending={upload.isPending}
              pendingLabel={localizeUi("ui.chat.chatgallery.uploading")}
              dragLabel={localizeUi("ui.chat.chatgallery.dropImagesToUpload")}
              onFilesSelected={handleUpload}
              icon={<ImagePlus size="1rem" />}
            />

            {isLoading && (
              <p className="text-center text-xs text-[var(--muted-foreground)]">
                {localizeUi("ui.chat.chatgallery.loadingGallery")}
              </p>
            )}

            {/* Empty state */}
            {!isLoading && !hasImages && (
              <div className="flex flex-col items-center gap-2 py-8 text-[var(--muted-foreground)]">
                <Sparkles size="1.5rem" className="opacity-40" />
                <p className="text-xs">{localizeUi("ui.chat.chatgallery.noImagesYet")}</p>
                <p className="text-[0.625rem] opacity-60">
                  {canIllustrate
                    ? localizeUi("ui.chat.chatgallery.uploadImagesOrGenerateIllustrationsToBuildYourGallery")
                    : localizeUi("ui.chat.chatgallery.uploadImagesToBuildYourGallery")}
                </p>
              </div>
            )}

            {/* Image grid */}
            {hasImages && (
              <PanelVirtualList
                listKey="chat-gallery:images"
                count={images.length}
                getItemKey={(index) => images[index]!.id}
                estimateSize={180}
                gap={galleryGap}
                columns={() => 2}
                renderRow={(index) => {
                  const img = images[index]!;
                  return (
                    <div
                      key={img.id}
                      className={cn(
                        "mari-gallery-card group relative overflow-hidden rounded-lg bg-[var(--secondary)] transition-all hover:ring-[var(--primary)]/40 hover:shadow-lg focus-within:ring-2 focus-within:ring-[var(--primary)]",
                        selectedImageIds.has(img.id) ? "ring-2 ring-[var(--primary)]" : "ring-1 ring-transparent",
                      )}
                    >
                      {(versionCounts.get(img.id) ?? 0) > 1 && (
                        <span
                          id={`image-version-count-${img.id}`}
                          className="pointer-events-none absolute left-2 top-2 z-10 inline-flex items-center gap-1 rounded-md bg-[var(--sidebar)] px-2 py-1 text-xs text-[var(--foreground)] shadow-sm"
                          aria-label={localizeUi("chat.imageVersions.count", {
                            count: versionCounts.get(img.id),
                          })}
                        >
                          <Images size="0.875rem" />
                          {versionCounts.get(img.id)}
                        </span>
                      )}
                      {selectingImages ? (
                        <span
                          aria-hidden="true"
                          className={cn(
                            "absolute right-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded-full border shadow-lg transition-colors",
                            selectedImageIds.has(img.id)
                              ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                              : "border-white/65 bg-black/55 text-transparent hover:bg-black/75",
                          )}
                        >
                          <Check size="0.9rem" />
                        </span>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => (selectingImages ? toggleImageSelection(img.id) : setLightbox(img))}
                        className="block w-full"
                        aria-pressed={selectingImages ? selectedImageIds.has(img.id) : undefined}
                        aria-describedby={
                          (versionCounts.get(img.id) ?? 0) > 1 ? `image-version-count-${img.id}` : undefined
                        }
                        aria-label={
                          selectingImages
                            ? localizeUi("ui.gallery.batch.toggleImageNamed", {
                                name: img.prompt || localizeUi("ui.chat.pinnedmediaviewer.galleryImage"),
                              })
                            : localizeUi("ui.chat.chatgallery.openGalleryImage")
                        }
                      >
                        <ChatImagePreview
                          src={img.url}
                          mobileWidth={BACKGROUND_THUMBNAIL_WIDTH}
                          desktopWidth={CHAT_IMAGE_PREVIEW_WIDTH}
                          alt={img.prompt || localizeUi("ui.chat.chatgallery.galleryImage")}
                          loading="lazy"
                          decoding="async"
                          className="aspect-square w-full bg-[var(--secondary)] object-contain transition-transform group-hover:scale-105"
                        />
                      </button>
                      {!selectingImages && (
                        <CustomEmojiTagButton
                          image={img}
                          allowEmoji={false}
                          allowBackground
                          onApply={(patch) =>
                            tagImage.mutate(
                              { image: img, patch },
                              { onError: () => toast.error(localizeUi("ui.chat.chatgallery.couldNotTag")) },
                            )
                          }
                          onDescribe={(description) =>
                            saveDescription.mutate({ imageId: img.id, description, ownerId: img.chatId })
                          }
                        />
                      )}
                      {/* One button for the picture's actions (pin, download, animate, add to a gallery, copy the
                          prompt, delete): six buttons over every thumbnail left little picture to see and made
                          Delete easy to hit by mistake (mobile QC m1 M9, m2 M12). */}
                      {!selectingImages && (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            const rect = event.currentTarget.getBoundingClientRect();
                            setImageMenu({ image: img, x: rect.right, y: rect.bottom + 4 });
                          }}
                          aria-haspopup="menu"
                          aria-expanded={imageMenu?.image.id === img.id}
                          aria-label={localizeUi("ui.chat.chatgallery.imageActions")}
                          title={localizeUi("ui.chat.chatgallery.imageActions")}
                          data-gallery-image-menu
                          className="absolute bottom-1 right-1 z-10 flex h-11 w-11 items-center justify-center rounded-full text-white focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-white"
                        >
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-black/55 shadow-sm backdrop-blur-sm transition-colors group-hover:bg-black/70">
                            <MoreHorizontal size="1rem" aria-hidden />
                          </span>
                        </button>
                      )}
                    </div>
                  );
                }}
              />
            )}
          </>
        )}

        {!assetSearchActive && sceneVideosEnabled && activeTab === "videos" && (
          <>
            {sceneVideosQuery.isLoading && sceneVideosEnabled && (
              <p className="text-center text-xs text-[var(--muted-foreground)]">
                {localizeUi("ui.chat.chatgallery.loadingSceneVideos")}
              </p>
            )}

            {!sceneVideosQuery.isLoading && !hasVideos && (
              <div className="flex flex-col items-center gap-2 py-8 text-[var(--muted-foreground)]">
                <Film size="1.5rem" className="opacity-40" />
                <p className="text-xs">{localizeUi("ui.chat.chatgallery.noVideosYet")}</p>
                <p className="text-[0.625rem] opacity-60">
                  {onGenerateVideo || onAnimateImage
                    ? localizeUi(
                        mode === "conversation"
                          ? "ui.chat.chatgallery.sendOrAnimateVideoMessagesToFillThisTab"
                          : "ui.chat.chatgallery.generateOrAnimateSceneVideosToFillThisTab",
                      )
                    : localizeUi("ui.chat.chatgallery.generatedSceneVideosWillAppearHere")}
                </p>
              </div>
            )}

            {hasVideos && (
              <section className="space-y-2">
                <div className="flex items-center gap-2 text-[0.6875rem] font-medium uppercase text-[var(--muted-foreground)]">
                  <Film size="0.75rem" />
                  {localizeUi(
                    mode === "conversation" ? "ui.chat.chatgallery.videoMessages" : "ui.chat.chatgallery.sceneVideos",
                  )}
                </div>
                <div className="grid grid-cols-1 gap-2 @sm:grid-cols-2">
                  {sceneVideos.map((video) => (
                    <div
                      key={video.id}
                      className="group relative overflow-hidden rounded-lg bg-[var(--secondary)] ring-1 ring-transparent transition-all hover:ring-[var(--primary)]/40 hover:shadow-lg focus-within:ring-2 focus-within:ring-[var(--primary)]"
                    >
                      <button
                        type="button"
                        onClick={() => setVideoLightbox(video)}
                        className="block w-full"
                        aria-label={localizeUi("ui.chat.chatgallery.openSceneVideo")}
                      >
                        <video
                          {...videoPreview(video.url)}
                          muted
                          playsInline
                          preload="metadata"
                          className="aspect-video w-full bg-black object-contain"
                        />
                      </button>
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end bg-gradient-to-t from-black/70 via-black/20 to-transparent opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 max-md:opacity-100">
                        <div className="flex w-full items-center justify-between gap-2 p-2">
                          <div className="min-w-0 text-white">
                            <div className="truncate text-[0.6875rem] font-medium">
                              {video.durationSeconds}
                              {localizeUi("ui.chat.chatgallery.sSceneVideo")}
                            </div>
                            <div className="truncate text-[0.625rem] text-white/70">{video.model}</div>
                          </div>
                          <div className="flex shrink-0 gap-1">
                            <button
                              type="button"
                              onClick={() => handlePinVideo(video)}
                              aria-label={localizeUi("ui.chat.chatgallery.pinVideoToChat")}
                              className="pointer-events-auto rounded-md bg-white/20 p-1.5 text-white transition-colors hover:bg-white/30"
                              title={localizeUi("ui.chat.chatgallery.pinToChat")}
                            >
                              <Pin size="0.75rem" />
                            </button>
                            <a
                              href={video.url}
                              download={getSceneVideoDownloadName(video)}
                              aria-label={localizeUi("ui.chat.chatgallery.downloadSceneVideo")}
                              className="pointer-events-auto rounded-md bg-white/20 p-1.5 text-white transition-colors hover:bg-white/30"
                              title={localizeUi("ui.chat.chatgallery.downloadVideo")}
                            >
                              <Download size="0.75rem" />
                            </a>
                            <button
                              type="button"
                              onClick={() => void handleDeleteVideo(video)}
                              disabled={deleteVideo.isPending}
                              aria-label={localizeUi("ui.chat.chatgallery.deleteSceneVideo")}
                              className="mari-chrome-accent-surface mari-accent-animated pointer-events-auto rounded-md border p-1.5 transition-colors disabled:cursor-wait disabled:opacity-60"
                              title={localizeUi("ui.chat.chatgallery.deleteSceneVideo")}
                            >
                              {deletingVideoId === video.id ? <Spinner size="sm" /> : <Trash2 size="0.75rem" />}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {imageMenu && (
        <ContextMenu
          x={imageMenu.x}
          y={imageMenu.y}
          align="end"
          destructiveTone="accent"
          onClose={() => setImageMenu(null)}
          items={[
            {
              label: localizeUi("ui.chat.chatgallery.pinToChat"),
              icon: <Pin size="0.875rem" />,
              onSelect: () => handlePinImage(imageMenu.image),
            },
            {
              label: localizeUi("ui.chat.chatgallery.downloadImage"),
              icon: <Download size="0.875rem" />,
              onSelect: () => void handleDownloadImage(imageMenu.image),
            },
            ...(sceneVideosEnabled && onAnimateImage
              ? [
                  {
                    label: localizeUi("ui.chat.chatgallery.animateIllustration"),
                    icon: <Film size="0.875rem" />,
                    disabled: isGeneratingVideo,
                    onSelect: () => void handleAnimateImage(imageMenu.image),
                  },
                ]
              : []),
            ...(assignTargets.length > 0
              ? [
                  {
                    label: localizeUi("ui.chat.chatgallery.assignToGallery"),
                    icon: <UserPlus size="0.875rem" />,
                    // The galleries to pick from open where this menu was.
                    onSelect: () => setAssignMenu(imageMenu),
                  },
                ]
              : []),
            {
              label: localizeUi("ui.chat.chatgallery.copyPrompt"),
              icon: <Copy size="0.875rem" />,
              disabled: !imageMenu.image.prompt.trim(),
              hint: imageMenu.image.prompt.trim() ? undefined : localizeUi("ui.chat.chatgallery.noPromptSaved"),
              onSelect: () => void handleCopyPrompt(imageMenu.image),
            },
            {
              label: localizeUi("ui.chat.chatgallery.delete"),
              icon: <Trash2 size="0.875rem" />,
              destructive: true,
              onSelect: () => setConfirmDeleteId(imageMenu.image.id),
            },
          ]}
        />
      )}
      {assignMenu && (
        <ContextMenu
          x={assignMenu.x}
          y={assignMenu.y}
          onClose={() => setAssignMenu(null)}
          items={assignTargets.map((target) => ({
            label: localizeUi("ui.chat.chatgallery.addToNamedGallery", { name: target.name }),
            icon: <UserPlus size="0.75rem" />,
            onSelect: () => {
              const image = assignMenu.image;
              assignImage.mutate(
                { image, target },
                {
                  onSuccess: (result) =>
                    toast.success(
                      localizeUi(
                        result.alreadyThere
                          ? result.labelUpdated
                            ? "ui.chat.chatgallery.alreadyInNamedGalleryLabelUpdated"
                            : "ui.chat.chatgallery.alreadyInNamedGallery"
                          : image.customKind === "background"
                            ? "ui.chat.chatgallery.addedBackgroundToNamedGallery"
                            : "ui.chat.chatgallery.addedToNamedGallery",
                        { name: target.name },
                      ),
                    ),
                  onError: (error) => toastError(error, localizeUi("ui.chat.chatgallery.couldNotAssign")),
                },
              );
            },
          }))}
        />
      )}

      {deleteImage && deleteStack && (
        <ChatImageDeleteDialog
          image={deleteImage}
          versionIds={deleteStack.versions.map((row) => row.id)}
          index={deleteStack.versions.findIndex((image) => image.id === deleteImage.id)}
          onClose={() => setConfirmDeleteId(null)}
          onDeleted={() => {
            setConfirmDeleteId(null);
            setLightbox(null);
          }}
        />
      )}

      {lightbox && (
        <ChatImageLightbox
          image={lightbox}
          images={allImages}
          regenerate={{}}
          onPin={handlePinImage}
          onClose={() => setLightbox(null)}
        />
      )}
      {sceneVideosEnabled && videoLightbox && (
        <ChatVideoLightbox video={videoLightbox} onPin={handlePinVideo} onClose={() => setVideoLightbox(null)} />
      )}
    </>
  );
}
