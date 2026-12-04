// ──────────────────────────────────────────────
// Card sprites: expression and full-body sprites, folders, cleanup, generation, and the video-call clips.
// One component for both libraries (sprites are stored per card id either way).
// ──────────────────────────────────────────────
import { CardProseSectionHeader as SectionHeader } from "./CardProse";
import { CardCallClipsGallery } from "./CardGalleryTab";
import { SpriteImageImport } from "../characters/SpriteImageImport";
import {
  useSpriteLibrary,
  SpriteLibraryShell,
  SpriteSelection,
  SpriteFolderGrid,
  type SpriteLibraryWardrobe,
  SpriteFolderSelect,
} from "../characters/SpriteLibrary";
import { useState, useEffect, useRef, useCallback, useId, useMemo } from "react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useCharacterSprites,
  useImportSpriteFolder,
  useUploadSprite,
  useDeleteSprite,
  useRenameSprite,
  useExportSprites,
  useCleanupSavedSprites,
  useRestoreSpriteCleanupBackup,
  useSpriteCapabilities,
  spriteKeys,
  type SpriteInfo,
} from "../../hooks/use-characters";
import { useInstalledCapabilityPackages } from "../../hooks/use-capability-packages";
import { showConfirmDialog, showPromptDialog } from "../../lib/app-dialogs";
import { SpriteGenerationModal } from "../ui/SpriteGenerationModal";
import { Trash2, X, Image, Upload, Plus, Crop, ImageDown, Eraser, Wand2, RotateCcw, Pencil } from "lucide-react";
import { cn } from "../../lib/utils";
import { downloadSpriteFile } from "../../lib/sprite-download";
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_DESTRUCTIVE, SHEET_BUTTON_QUIET } from "../ui/neutral-surface-styles";
import { SpriteFrameEditor } from "../ui/SpriteFrameEditor";
import { SpriteWandCleanupEditor } from "../ui/SpriteWandCleanupEditor";
import { ContextMenu } from "../ui/ContextMenu";
import { normalizeSpriteExpressionLabel } from "@marinara-engine/shared";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Spinner } from "../ui/Spinner";
import type { CardLibrary } from "@marinara-engine/shared";

// Copy that names the library; everything else is shared.
const CARD_SPRITES_COPY = {
  character: {
    title: "ui.characters.spritestab.characterSprites",
    clipsSubtitle: "ui.characters.spritestab.uploadVnStyleSpritesAndVideoCallClipsFor",
    librarySubtitle: "sprites.library.intro",
  },
  persona: {
    title: "ui.personas.personaspritestab.personaSprites",
    clipsSubtitle: "ui.personas.personaspritestab.uploadVnStyleSpritesAndVideoCallClipsFor",
    librarySubtitle: "ui.personas.personaspritestab.uploadVnStyleSpritesForYourPersonaTheseAre",
  },
} as const;

const DEFAULT_EXPRESSIONS = [
  "neutral",
  "happy",
  "sad",
  "angry",
  "surprised",
  "embarrassed",
  "thinking",
  "laughing",
  "worried",
  "scared",
  "disgusted",
  "love",
  "smirk",
  "crying",
  "determined",
  "hurt",
];

function sanitizeSpriteExportFolderName(value: string, fallback: string): string {
  const sanitized = value
    .replace(/[\\/]/g, "_")
    .replace(/[^a-z0-9._ -]+/gi, "_")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.\s_-]+|[.\s_-]+$/g, "");
  return sanitized || fallback;
}

export function CardSpritesTab({
  library: cardLibrary,
  cardId,
  cardName,
  defaultAppearance,
  defaultAvatarUrl,
  wardrobe,
}: {
  library: CardLibrary;
  cardId: string;
  cardName?: string;
  defaultAppearance?: string;
  defaultAvatarUrl?: string | null;
  /** Wardrobe badges on folders and the wardrobe's "Show folder" request (#10095). */
  wardrobe?: SpriteLibraryWardrobe;
}) {
  const { t: localizeUi } = useUiTranslation();
  const copy = CARD_SPRITES_COPY[cardLibrary];
  type SpriteCategory = "expressions" | "full-body" | "clips";

  const { data: sprites, isLoading } = useCharacterSprites(cardId);
  const { data: spriteCapabilities } = useSpriteCapabilities();
  const { data: installedCapabilities = [] } = useInstalledCapabilityPackages(true);
  const conversationCallsInstalled = installedCapabilities.some(
    (item) => item.status === "active" && item.manifest.kind.includes("conversation-calls"),
  );
  const uploadSprite = useUploadSprite();
  const importFolder = useImportSpriteFolder();
  const deleteSprite = useDeleteSprite();
  const renameSprite = useRenameSprite();
  const exportSprites = useExportSprites();
  const cleanupSavedSprites = useCleanupSavedSprites();
  const restoreSpriteCleanupBackup = useRestoreSpriteCleanupBackup();
  const queryClient = useQueryClient();
  const [category, setCategory] = useState<SpriteCategory>("expressions");
  const [addOpen, setAddOpen] = useState(false);
  const [cleanupOpen, setCleanupOpen] = useState(false);
  const [detailsExpression, setDetailsExpression] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [cleaningSprites, setCleaningSprites] = useState(false);
  const [savedCleanupStrength, setSavedCleanupStrength] = useState(35);
  const [restoringCleanup, setRestoringCleanup] = useState(false);
  const [lastCleanupBackupId, setLastCleanupBackupId] = useState<string | null>(null);
  const [exportAnchor, setExportAnchor] = useState<{ x: number; y: number } | null>(null);
  const [framingSprite, setFramingSprite] = useState<SpriteInfo | null>(null);
  const [savingFrame, setSavingFrame] = useState(false);
  const [wandCleanupSprite, setWandCleanupSprite] = useState<SpriteInfo | null>(null);
  const [savingWandCleanup, setSavingWandCleanup] = useState(false);
  const [deleteSpriteRequest, setDeleteSpriteRequest] = useState<SpriteInfo | null>(null);
  const [deletingSprites, setDeletingSprites] = useState<"single" | "selected" | null>(null);
  const [folderProgress, setFolderProgress] = useState<{ done: number; total: number } | null>(null);
  const [spriteGenOpen, setSpriteGenOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingExpressionRef = useRef("");
  const pendingReplaceRef = useRef(false);

  const allSprites = useMemo(() => sprites ?? [], [sprites]);
  const categorySprites = allSprites.filter((s) =>
    category === "clips"
      ? false
      : category === "full-body"
        ? s.expression.startsWith("full_")
        : !s.expression.startsWith("full_"),
  );
  const library = useSpriteLibrary(cardId, categorySprites, category === "full-body" ? "full-body" : "expressions");
  // A wardrobe item's "Show folder" (#10095) lands in the folder's own family (faces or bodies).
  const focusCategory = wardrobe?.focus
    ? library.query.data?.folders.find((folder) => folder.id === wardrobe.focus?.folderId)?.category
    : undefined;
  // Once per request: picking another tab while the folder is still loading is the user's call.
  const focusNonce = wardrobe?.focus?.nonce;
  useEffect(() => {
    if (focusCategory && focusCategory !== category) setCategory(focusCategory);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per request and once its folder is known
  }, [focusNonce, focusCategory]);
  const visibleSprites = library.visible;
  const selectedSprites = visibleSprites.filter((sprite) => library.selected.includes(sprite.expression));
  const detailSprite = allSprites.find((sprite) => sprite.expression === detailsExpression) ?? null;
  const spriteBusy =
    uploading || !!folderProgress || cleaningSprites || !!deletingSprites || savingFrame || savingWandCleanup;
  const spriteActionClass = "mari-editor-action min-h-[44px]! px-3 md:min-h-9!";
  const addPanelId = useId();
  const cleanupPanelId = useId();
  useEffect(() => {
    if (library.selected.length === 0) setCleanupOpen(false);
  }, [library.selected.length]);
  useEffect(() => {
    if (category === "clips" && !conversationCallsInstalled) setCategory("expressions");
  }, [category, conversationCallsInstalled]);
  const portraitExpressionSprites = allSprites.filter((sprite) => !sprite.expression.toLowerCase().startsWith("full_"));
  const existingExpressions = new Set(
    categorySprites.map((sprite) =>
      category === "full-body"
        ? (sprite.label ?? sprite.expression).replace(/^full_/, "")
        : (sprite.label ?? sprite.expression),
    ),
  );
  const suggestedExpressions = DEFAULT_EXPRESSIONS.filter((e) => !existingExpressions.has(e));
  const spriteGenerationUnavailable = spriteCapabilities?.spriteGenerationAvailable === false;
  const spriteGenerationReason = spriteCapabilities?.reason ?? localizeUi("ui.cards.sprites.generationUnavailable");
  const backgroundCleanupUnavailable = spriteCapabilities?.backgroundRemovalAvailable === false;
  const backgroundCleanupReason = spriteCapabilities?.reason ?? localizeUi("ui.cards.sprites.cleanupUnavailable");

  const categoryTabs = (
    <div className="inline-flex rounded-xl bg-[var(--secondary)] p-1 ring-1 ring-[var(--border)] max-md:w-full max-md:[&>button]:min-w-0 max-md:[&>button]:flex-1">
      {[
        { id: "expressions" as const, label: localizeUi("sprites.library.expressions") },
        { id: "full-body" as const, label: localizeUi("sprites.library.fullBody") },
        ...(conversationCallsInstalled ? [{ id: "clips" as const, label: localizeUi("sprites.library.clips") }] : []),
      ].map((tab) => (
        <button
          key={tab.id}
          type="button"
          disabled={spriteBusy}
          onClick={() => {
            setCategory(tab.id);
            // A tab the user picks wins over a folder jump still waiting for its sprites.
            wardrobe?.onCancelFocus?.();
            library.setSelected([]);
            setCleanupOpen(false);
          }}
          aria-pressed={category === tab.id}
          className={cn(
            "min-h-[44px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 md:min-h-9",
            category === tab.id
              ? "bg-[var(--primary)]/15 text-[var(--primary)]"
              : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );

  const normalizeExpressionForCategory = useCallback(
    (raw: string) => normalizeSpriteExpressionLabel(raw, { fullBody: category === "full-body" }),
    [category],
  );

  const displayExpression = useCallback(
    (stored: string) => {
      const label = allSprites.find((sprite) => sprite.expression === stored)?.label ?? stored;
      return category === "full-body" ? label.replace(/^full_/, "") : label;
    },
    [allSprites, category],
  );

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const expression = pendingExpressionRef.current;
    if (!expression) return;

    setUploading(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await uploadSprite.mutateAsync({
          characterId: cardId,
          expression,
          image: reader.result as string,
          ...(!pendingReplaceRef.current ? { folderId: null } : {}),
        });
        pendingExpressionRef.current = "";
      } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error));
      } finally {
        setUploading(false);
      }
    };
    reader.onerror = () => {
      toast.error(localizeUi("sprites.library.readFailed"));
      setUploading(false);
    };
    reader.readAsDataURL(file);
    // Reset input so same file can be re-selected
    e.target.value = "";
  };

  /** Open the sprite picker unless another single-file upload is already running. */
  const startUpload = (expression: string, replace = false) => {
    if (uploading || !expression) return;
    pendingExpressionRef.current = expression;
    pendingReplaceRef.current = replace;
    fileInputRef.current?.click();
  };

  const handleImageFiles = async (files: File[]) => {
    if (!files.length || spriteBusy) return;
    setFolderProgress({ done: 0, total: files.length });
    try {
      const result = await importFolder.mutateAsync({
        characterId: cardId,
        files,
        folderId: null,
        preserveFolders: false,
        fullBody: category === "full-body",
        onProgress: setFolderProgress,
      });
      const notify =
        result.imported === 0
          ? result.failed
            ? toast.error
            : toast.warning
          : result.failed
            ? toast.warning
            : toast.success;
      notify(
        localizeUi(
          result.imported
            ? "sprites.library.importResult"
            : result.failed
              ? "sprites.library.importFailed"
              : "sprites.library.noImages",
          { count: result.imported || result.failed },
        ),
        {
          description:
            [
              result.imported > 0 &&
                result.failed > 0 &&
                localizeUi("sprites.library.importFailed", { count: result.failed }),
              result.firstError,
            ]
              .filter(Boolean)
              .join(" ") || undefined,
        },
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    } finally {
      setFolderProgress(null);
    }
  };

  const handleDeleteSingleSprite = useCallback(async () => {
    if (!deleteSpriteRequest) return;
    setDeletingSprites("single");
    try {
      await deleteSprite.mutateAsync({ characterId: cardId, expression: deleteSpriteRequest.expression });
      setDeleteSpriteRequest(null);
      setDetailsExpression(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    } finally {
      setDeletingSprites(null);
    }
  }, [cardId, deleteSprite, deleteSpriteRequest]);

  const handleRenameSprite = useCallback(
    async (sprite: SpriteInfo) => {
      const nextExpression = await showPromptDialog({
        title: localizeUi("ui.characters.spritestab.renameSprite"),
        message: localizeUi("ui.characters.spritestab.renameSpriteFor", {
          value1: displayExpression(sprite.expression),
        }),
        defaultValue: displayExpression(sprite.expression),
        placeholder: localizeUi("ui.characters.spritestab.expressionNameEGHappySadAngry"),
        confirmLabel: localizeUi("ui.characters.spritestab.rename"),
        tone: "accent",
      });
      const normalized = nextExpression ? normalizeExpressionForCategory(nextExpression) : "";
      if (!normalized || normalized === (sprite.label ?? sprite.expression)) return;
      try {
        await renameSprite.mutateAsync({
          characterId: cardId,
          expression: sprite.expression,
          nextExpression: normalized,
        });
        toast.success(localizeUi("ui.characters.spritestab.renamedSprite"));
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : localizeUi("ui.characters.spritestab.failedToRenameSprite"),
        );
      }
    },
    [cardId, displayExpression, localizeUi, normalizeExpressionForCategory, renameSprite],
  );

  const handleDeleteSelectedSprites = async () => {
    const targets = selectedSprites;
    if (!targets.length || spriteBusy) return;
    if (
      !(await showConfirmDialog({
        title: localizeUi("sprites.library.deleteSelectedTitle", { count: targets.length }),
        message: localizeUi("sprites.library.deleteSelectedMessage", { count: targets.length }),
        confirmLabel: localizeUi("lorebook.editor.batch.delete"),
        tone: "destructive",
      }))
    )
      return;
    setDeletingSprites("selected");
    try {
      for (const sprite of targets) {
        await deleteSprite.mutateAsync({ characterId: cardId, expression: sprite.expression });
      }
      library.setSelected([]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    } finally {
      setDeletingSprites(null);
    }
  };

  const handleExportSprites = useCallback(
    async (spritesToExport: SpriteInfo[], modeLabel: "visible" | "all") => {
      if (spritesToExport.length === 0) return;

      setExporting(true);

      try {
        const scopeLabel =
          modeLabel === "all" ? "sprites" : category === "full-body" ? "full-body-sprites" : "expressions";
        const folderName = sanitizeSpriteExportFolderName(`${cardName || cardLibrary}-${scopeLabel}`, "sprites");
        const saveStatus = await exportSprites.mutateAsync({
          characterId: cardId,
          expressions: spritesToExport.map((sprite) => sprite.expression),
          folderName,
        });
        if (saveStatus === "saved")
          toast.success(
            modeLabel === "all"
              ? localizeUi("ui.characters.spritestab.exportedValue1SpriteValue2AsAFolder", {
                  value1: spritesToExport.length,
                  value2: spritesToExport.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
                })
              : localizeUi("ui.characters.spritestab.exportedValue1Value2SpriteValue3AsAFolder", {
                  value1: spritesToExport.length,
                  value2:
                    category === "full-body"
                      ? localizeUi("ui.characters.spritestab.fullBody_0fbbc4a")
                      : localizeUi("ui.characters.spritestab.expression"),
                  value3: spritesToExport.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
                }),
          );
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : localizeUi("ui.characters.spritestab.noSpritesWereExportedPleaseTryAgain"),
        );
      } finally {
        setExporting(false);
      }
    },
    [category, cardId, cardLibrary, cardName, exportSprites, localizeUi],
  );

  const handleCleanVisibleSprites = useCallback(async () => {
    const cleanupSprites = visibleSprites.filter((sprite) => library.selected.includes(sprite.expression));
    if (cleanupSprites.length === 0) return;

    const modeLabel = category === "full-body" ? "full-body" : "expression";
    if (
      !(await showConfirmDialog({
        title: localizeUi("ui.characters.spritestab.cleanSpriteBackgrounds"),
        message: localizeUi("ui.characters.spritestab.cleanBackgroundsOnValue1SavedValue2SpriteValue3At", {
          value1: cleanupSprites.length,
          value2: modeLabel,
          value3: cleanupSprites.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
          value4: savedCleanupStrength,
        }),
        confirmLabel: localizeUi("ui.characters.spritestab.clean"),
      }))
    ) {
      return;
    }

    setCleaningSprites(true);
    try {
      const result = await cleanupSavedSprites.mutateAsync({
        characterId: cardId,
        expressions: cleanupSprites.map((sprite) => sprite.expression),
        cleanupStrength: savedCleanupStrength,
        engine: "auto",
      });

      if (result.processed > 0) {
        setLastCleanupBackupId(result.backupId ?? null);
        const engineDetails =
          result.backgroundRemoverProcessed && result.builtinProcessed
            ? ` with automatic matte cleanup and AI fallback`
            : result.backgroundRemoverProcessed
              ? ` with AI fallback`
              : ` with automatic matte cleanup`;
        toast.success(
          localizeUi("ui.characters.spritestab.cleanedValue1SavedSpriteValue2Value3", {
            value1: result.processed,
            value2: result.processed === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
            value3: engineDetails,
          }),
        );
      }
      if (result.failed.length > 0) {
        toast.warning(
          localizeUi("ui.characters.spritestab.value1SpriteValue2CouldNotBeCleaned", {
            value1: result.failed.length,
            value2: result.failed.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
          }),
        );
      }
    } catch (err: any) {
      toast.error(err?.message || localizeUi("ui.characters.spritestab.failedToCleanSavedSprites"));
    } finally {
      setCleaningSprites(false);
      setCleanupOpen(false);
    }
  }, [library.selected, category, cardId, cleanupSavedSprites, savedCleanupStrength, visibleSprites, localizeUi]);

  const handleRestoreLastCleanup = useCallback(async () => {
    if (!lastCleanupBackupId) return;
    setRestoringCleanup(true);
    try {
      const result = await restoreSpriteCleanupBackup.mutateAsync({
        characterId: cardId,
        backupId: lastCleanupBackupId,
      });
      if (result.restored > 0) {
        toast.success(
          localizeUi("ui.characters.spritestab.restoredValue1SpriteValue2FromTheCleanupBackup", {
            value1: result.restored,
            value2: result.restored === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
          }),
        );
      }
      if (result.failed.length > 0) {
        toast.warning(
          localizeUi("ui.characters.spritestab.value1SpriteValue2CouldNotBeRestored", {
            value1: result.failed.length,
            value2: result.failed.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
          }),
        );
      } else {
        setLastCleanupBackupId((current) => (current === lastCleanupBackupId ? null : current));
      }
    } catch (err: any) {
      toast.error(err?.message || localizeUi("ui.characters.spritestab.failedToRestoreSpriteCleanupBackup"));
    } finally {
      setRestoringCleanup(false);
    }
  }, [cardId, lastCleanupBackupId, restoreSpriteCleanupBackup, localizeUi]);

  const handleApplySpriteFrame = useCallback(
    async (croppedDataUrl: string) => {
      if (!framingSprite) return;

      setSavingFrame(true);
      try {
        await uploadSprite.mutateAsync({
          characterId: cardId,
          expression: framingSprite.expression,
          image: croppedDataUrl,
        });
        toast.success(
          localizeUi("ui.characters.spritestab.framedValue1Sprite", {
            value1: displayExpression(framingSprite.expression),
          }),
        );
        setFramingSprite(null);
      } finally {
        setSavingFrame(false);
      }
    },
    [cardId, displayExpression, framingSprite, uploadSprite, localizeUi],
  );

  const handleApplyWandCleanup = useCallback(
    async (cleanedDataUrl: string) => {
      if (!wandCleanupSprite) return;

      setSavingWandCleanup(true);
      try {
        await uploadSprite.mutateAsync({
          characterId: cardId,
          expression: wandCleanupSprite.expression,
          image: cleanedDataUrl,
        });
        toast.success(
          localizeUi("ui.characters.spritestab.cleanedValue1Sprite", {
            value1: displayExpression(wandCleanupSprite.expression),
          }),
        );
        setWandCleanupSprite(null);
      } finally {
        setSavingWandCleanup(false);
      }
    },
    [cardId, displayExpression, uploadSprite, wandCleanupSprite, localizeUi],
  );

  if (category === "clips") {
    return (
      <div className="space-y-6">
        <SectionHeader
          title={localizeUi(copy.title)}
          subtitle={localizeUi(copy.clipsSubtitle)}
          helpText={localizeUi("sprites.library.help")}
        />

        {categoryTabs}

        <CardCallClipsGallery library={cardLibrary} cardId={cardId} cardName={cardName} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title={localizeUi(copy.title)}
        subtitle={localizeUi(copy.librarySubtitle)}
        helpText={localizeUi("sprites.library.help")}
      />
      <SpriteLibraryShell
        library={library}
        busy={spriteBusy}
        toolbar={
          <>
            {categoryTabs}
            <div className="flex flex-wrap items-center gap-2 max-md:grid max-md:w-full max-md:grid-cols-2">
              <button
                type="button"
                className={spriteActionClass}
                disabled={exporting || !allSprites.length || spriteBusy}
                aria-haspopup="menu"
                aria-expanded={!!exportAnchor}
                onClick={(event) => {
                  const rect = event.currentTarget.getBoundingClientRect();
                  setExportAnchor({ x: rect.right - 192, y: rect.bottom + 4 });
                }}
              >
                <ImageDown size={14} />
                {localizeUi(exporting ? "ui.characters.spritestab.exporting" : "ui.characters.spritestab.export")}
              </button>
              <button
                type="button"
                className={cn(spriteActionClass, "mari-editor-action--primary mari-editor-action--accent")}
                disabled={spriteBusy}
                aria-expanded={addOpen}
                aria-controls={addPanelId}
                onClick={() => setAddOpen(!addOpen)}
              >
                {addOpen ? <X size={14} /> : <Plus size={14} />}
                {localizeUi(addOpen ? "sprites.library.close" : "sprites.library.addSprites")}
              </button>
            </div>
          </>
        }
        selectionActions={
          <>
            <button
              type="button"
              className={spriteActionClass}
              disabled={spriteBusy || backgroundCleanupUnavailable || selectedSprites.length === 0}
              title={backgroundCleanupUnavailable ? backgroundCleanupReason : undefined}
              aria-expanded={cleanupOpen}
              aria-controls={cleanupPanelId}
              onClick={() => setCleanupOpen(!cleanupOpen)}
            >
              <Eraser size={14} />
              {localizeUi("ui.characters.spritestab.cleanBackgrounds")}
            </button>
            <button
              type="button"
              className={cn(spriteActionClass, "mari-editor-action--danger")}
              disabled={spriteBusy || selectedSprites.length === 0}
              onClick={() => void handleDeleteSelectedSprites()}
            >
              <Trash2 size={14} />
              {localizeUi("sprites.library.deleteSelected")}
            </button>
          </>
        }
      >
        <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleUpload} />

        {exportAnchor && (
          <ContextMenu
            x={exportAnchor.x}
            y={exportAnchor.y}
            autoFocus
            onClose={() => setExportAnchor(null)}
            items={[
              {
                label: localizeUi(
                  category === "full-body"
                    ? "ui.characters.spritestab.fullBodyOnly"
                    : "ui.characters.spritestab.expressionsOnly",
                ),
                icon: <ImageDown size={14} />,
                disabled: !categorySprites.length,
                onSelect: () => void handleExportSprites(categorySprites, "visible"),
              },
              {
                label: localizeUi("ui.characters.spritestab.allSprites"),
                icon: <ImageDown size={14} />,
                onSelect: () => void handleExportSprites(allSprites, "all"),
              },
            ]}
          />
        )}

        {addOpen && (
          <section
            id={addPanelId}
            className="space-y-3 rounded-xl border border-[var(--border)] p-4"
            aria-label={localizeUi("sprites.library.addSprites")}
          >
            <div className="grid grid-cols-2 items-stretch gap-2 md:flex md:flex-wrap md:items-center">
              <SpriteImageImport
                disabled={spriteBusy}
                pending={!!folderProgress || uploading}
                onImport={handleImageFiles}
              />
              <button
                type="button"
                className={cn(spriteActionClass, "col-span-2")}
                disabled={spriteGenerationUnavailable || spriteBusy}
                title={spriteGenerationUnavailable ? spriteGenerationReason : undefined}
                onClick={() => setSpriteGenOpen(true)}
              >
                <Wand2 size={14} />
                {localizeUi("ui.characters.spritestab.generateSprite")}
              </button>
            </div>
            {spriteGenerationUnavailable && (
              <p className="text-xs text-[var(--muted-foreground)]">{spriteGenerationReason}</p>
            )}
            {category === "expressions" && suggestedExpressions.length > 0 && (
              <div>
                <p className="mb-2 text-xs text-[var(--muted-foreground)]">
                  {localizeUi("ui.characters.spritestab.quickAdd")}
                </p>
                <div className="flex flex-wrap gap-2">
                  {suggestedExpressions.slice(0, 12).map((expression) => (
                    <button
                      type="button"
                      key={expression}
                      className={spriteActionClass}
                      disabled={spriteBusy}
                      onClick={() => startUpload(expression)}
                    >
                      {expression}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {folderProgress && (
          <p role="status" className="flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
            <Spinner size="sm" />
            {localizeUi("ui.noodle.noodleprofilesurface.uploading_de27240")} {folderProgress.done}/
            {folderProgress.total}
          </p>
        )}
        {cleanupOpen && selectedSprites.length > 0 && (
          <section
            id={cleanupPanelId}
            className="space-y-3 rounded-xl border border-[var(--border)] p-4"
            aria-label={localizeUi("ui.characters.spritestab.cleanBackgrounds")}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold">{localizeUi("ui.characters.spritestab.cleanBackgrounds")}</h4>
              <span className="text-xs text-[var(--muted-foreground)]">
                {localizeUi("sprites.library.selected", { count: selectedSprites.length })}
              </span>
            </div>
            <label htmlFor={cleanupPanelId + "-strength"} className="block text-xs font-medium">
              {localizeUi("ui.characters.spritestab.cleanupStrength")}
            </label>
            <div className="flex items-center gap-3 text-xs text-[var(--muted-foreground)]">
              <span>{localizeUi("ui.characters.spritestab.soft")}</span>
              <input
                id={cleanupPanelId + "-strength"}
                type="range"
                min={0}
                max={100}
                step={1}
                value={savedCleanupStrength}
                disabled={cleaningSprites}
                onChange={(event) => setSavedCleanupStrength(Number(event.target.value))}
                className="min-w-0 flex-1 accent-[var(--primary)]"
              />
              <span>{localizeUi("ui.characters.spritestab.aggressive")}</span>
              <output htmlFor={cleanupPanelId + "-strength"} className="tabular-nums">
                {savedCleanupStrength}
              </output>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={cn(spriteActionClass, "mari-editor-action--primary")}
                disabled={spriteBusy}
                onClick={() => void handleCleanVisibleSprites()}
              >
                <Eraser size={14} />
                {localizeUi("sprites.library.cleanSelected", { count: selectedSprites.length })}
              </button>
              <button
                type="button"
                className={spriteActionClass}
                disabled={cleaningSprites}
                onClick={() => setCleanupOpen(false)}
              >
                {localizeUi("sprites.library.cancel")}
              </button>
            </div>
          </section>
        )}
        {cleaningSprites && (
          <p role="status" className="flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
            <Spinner size="sm" />
            {localizeUi("ui.characters.spritestab.applyingAutomaticMatteCleanupToSavedSprites")}
          </p>
        )}
        {lastCleanupBackupId && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted-foreground)]">
            <span>{localizeUi("ui.characters.spritestab.lastCleanupHasARestorePoint")}</span>
            <button
              type="button"
              className={spriteActionClass}
              disabled={restoringCleanup || spriteBusy}
              onClick={() => void handleRestoreLastCleanup()}
            >
              <RotateCcw size={14} />
              {localizeUi("ui.characters.spritestab.undoCleanup")}
            </button>
          </div>
        )}

        {isLoading ? (
          <div className="grid grid-cols-2 gap-3 @md:grid-cols-3 @xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="shimmer aspect-[3/4] rounded-xl" />
            ))}
          </div>
        ) : visibleSprites.length || library.folders.length ? (
          <SpriteFolderGrid
            key={category}
            library={library}
            busy={spriteBusy}
            wardrobe={wardrobe}
            renderSprite={(sprite) => (
              <div
                key={sprite.expression}
                data-sprite-card
                className={cn(
                  "group relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] transition-colors hover:border-[var(--primary)]/30",
                  library.selected.includes(sprite.expression) &&
                    "border-[var(--primary)] ring-1 ring-[var(--primary)]/20",
                )}
              >
                <SpriteSelection library={library} sprite={sprite} disabled={spriteBusy} />
                <button
                  type="button"
                  className="block w-full text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--primary)]"
                  disabled={spriteBusy}
                  aria-label={localizeUi("sprites.library.previewSprite", {
                    name: displayExpression(sprite.expression),
                  })}
                  data-drag-surface
                  onClick={() => setDetailsExpression(sprite.expression)}
                >
                  <div className="aspect-[3/4] w-full bg-[var(--secondary)]">
                    <img
                      src={sprite.url}
                      alt={sprite.label ?? sprite.expression}
                      loading="lazy"
                      draggable={false}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <span className="block break-words p-3 text-xs font-medium capitalize">
                    {displayExpression(sprite.expression)}
                  </span>
                </button>
              </div>
            )}
          />
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-[var(--border)] py-12 text-center">
            <Image size="1.75rem" className="text-[var(--muted-foreground)]/40" />
            <div>
              <p className="text-sm font-medium text-[var(--muted-foreground)]">
                {localizeUi(library.search ? "sprites.library.noMatches" : "sprites.library.emptyType")}
              </p>
              <p className="mt-0.5 text-xs text-[var(--muted-foreground)]/60">
                {localizeUi(library.search ? "sprites.library.tryAnotherSearch" : "sprites.library.emptyHint")}
              </p>
            </div>
          </div>
        )}

        <Modal
          open={!!detailSprite}
          onClose={() => {
            setDetailsExpression(null);
            setFramingSprite(null);
            setWandCleanupSprite(null);
          }}
          title={
            framingSprite
              ? localizeUi("ui.characters.spritestab.frame")
              : detailSprite
                ? displayExpression(detailSprite.expression)
                : localizeUi("sprites.library.preview")
          }
          width={framingSprite ? "max-w-4xl" : "max-w-3xl"}
          closeDisabled={savingFrame || savingWandCleanup || uploading}
          panelClassName="mari-editor-shell mari-editor-legacy-bridge [overflow-wrap:anywhere]"
        >
          {detailSprite &&
            (framingSprite ? (
              <SpriteFrameEditor
                imageUrl={framingSprite.url}
                label={displayExpression(framingSprite.expression)}
                applying={savingFrame}
                onApply={handleApplySpriteFrame}
                onClose={() => {
                  if (!savingFrame) setFramingSprite(null);
                }}
              />
            ) : (
              <div className="grid gap-5 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
                <div className="flex min-h-0 items-center justify-center rounded-xl bg-[var(--secondary)]">
                  <img
                    src={detailSprite.url}
                    alt={displayExpression(detailSprite.expression)}
                    className="max-h-[55vh] w-full object-contain"
                  />
                </div>
                <div className="min-w-0 space-y-4">
                  <div>
                    <p className="text-sm font-semibold capitalize">{displayExpression(detailSprite.expression)}</p>
                    <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                      {localizeUi(
                        category === "full-body" ? "sprites.library.fullBody" : "sprites.library.expressions",
                      )}
                    </p>
                  </div>
                  <SpriteFolderSelect library={library} sprite={detailSprite} busy={spriteBusy} />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={spriteActionClass}
                      disabled={spriteBusy || library.mutation.isPending}
                      onClick={() => void handleRenameSprite(detailSprite)}
                    >
                      <Pencil size={14} />
                      {localizeUi("ui.characters.spritestab.rename")}
                    </button>
                    <button
                      type="button"
                      className={spriteActionClass}
                      disabled={spriteBusy || library.mutation.isPending}
                      onClick={() => startUpload(detailSprite.expression, true)}
                    >
                      <Upload size={14} />
                      {localizeUi("settings.notifications.customSound.actions.replace")}
                    </button>
                    <button
                      type="button"
                      className={spriteActionClass}
                      disabled={spriteBusy || library.mutation.isPending}
                      onClick={() => setFramingSprite(detailSprite)}
                    >
                      <Crop size={14} />
                      {localizeUi("ui.characters.spritestab.frame")}
                    </button>
                    <button
                      type="button"
                      className={spriteActionClass}
                      disabled={spriteBusy || library.mutation.isPending}
                      onClick={() => {
                        setWandCleanupSprite(detailSprite);
                        setDetailsExpression(null);
                      }}
                    >
                      <Eraser size={14} />
                      {localizeUi("ui.characters.spritestab.cleanBackgrounds")}
                    </button>
                    <button
                      type="button"
                      className={spriteActionClass}
                      disabled={spriteBusy || library.mutation.isPending}
                      onClick={() => void downloadSpriteFile(detailSprite)}
                    >
                      <ImageDown size={14} />
                      {localizeUi("ui.characters.charactergallerytab.download")}
                    </button>
                  </div>
                  <div className="border-t border-[var(--border)] pt-3">
                    <button
                      type="button"
                      className={cn(spriteActionClass, "mari-editor-action--danger")}
                      disabled={spriteBusy || library.mutation.isPending}
                      onClick={() => {
                        setDetailsExpression(null);
                        setDeleteSpriteRequest(detailSprite);
                      }}
                    >
                      <Trash2 size={14} />
                      {localizeUi("ui.characters.spritestab.deleteSprite")}
                    </button>
                  </div>
                </div>
              </div>
            ))}
        </Modal>

        {wandCleanupSprite && (
          <SpriteWandCleanupEditor
            imageUrl={wandCleanupSprite.url}
            label={displayExpression(wandCleanupSprite.expression)}
            applying={savingWandCleanup}
            onApply={handleApplyWandCleanup}
            onClose={() => {
              if (!savingWandCleanup) setWandCleanupSprite(null);
            }}
          />
        )}

        {deleteSpriteRequest && (
          <Modal
            open
            onClose={() => {
              if (!deletingSprites) setDeleteSpriteRequest(null);
            }}
            title={localizeUi("ui.characters.spritestab.deleteSprite")}
            width="max-w-sm"
            pullToClose={false}
            closeButtonClassName="max-sm:hidden"
            closeDisabled={!!deletingSprites}
            footer={
              <>
                <button
                  type="button"
                  onClick={() => void handleDeleteSingleSprite()}
                  disabled={!!deletingSprites}
                  className={SHEET_BUTTON_DESTRUCTIVE}
                >
                  {deletingSprites === "single" && <Spinner size="sm" />}
                  {localizeUi("ui.personas.personaspritestab.deleteSprite")}
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteSpriteRequest(null)}
                  disabled={!!deletingSprites}
                  className={SHEET_BUTTON_QUIET}
                >
                  {localizeUi("chat.delete.dialog.cancel")}
                </button>
              </>
            }
          >
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-[var(--foreground)]">
                {localizeUi("ui.characters.spritestab.deleteSpriteFor")}
                {displayExpression(deleteSpriteRequest.expression)}"?
              </p>
            </div>
          </Modal>
        )}

        {/* Sprite Generation Modal */}
        <SpriteGenerationModal
          open={spriteGenOpen}
          onClose={() => setSpriteGenOpen(false)}
          entityId={cardId}
          initialSpriteType={category === "full-body" ? "full-body" : "expressions"}
          existingExpressionSprites={portraitExpressionSprites}
          defaultAppearance={defaultAppearance}
          defaultAvatarUrl={defaultAvatarUrl}
          onSpritesGenerated={() => {
            queryClient.invalidateQueries({ queryKey: spriteKeys.list(cardId) });
          }}
        />
      </SpriteLibraryShell>
    </div>
  );
}
