/**
 * Wardrobe JSON import & export (#10416), without a window: a ⋯ menu on the Wardrobe heading (Import JSON file,
 * Paste JSON, Export JSON) and an inline panel in the section for pasting and for picking the items to bring in.
 * Review checklist precedent: NovelAI metadata import checklist (all items selected by default, uncheck to skip).
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { AlertTriangle, ClipboardPaste, FileJson, Image as ImageIcon, MoreHorizontal, Upload } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  buildWardrobeJsonExport,
  mergeImportedWardrobeItems,
  parseWardrobeJsonImport,
  WARDROBE_ITEMS_MAX,
  type LorebookEntryImage,
  type ParsedWardrobeImportItem,
  type WardrobeExportImage,
  type WardrobeItem,
  type WardrobeJsonImportSource,
} from "@marinara-engine/shared";

import { uploadReferenceImage } from "../../hooks/use-lorebooks";
import { api } from "../../lib/api-client";
import { downloadJsonFile, sanitizeExportFilenamePart } from "../../lib/download-json";
import { cn, generateClientId } from "../../lib/utils";
import { useUIStore } from "../../stores/ui.store";
import type { CardProseVariant } from "./CardProse";
import { Checkbox } from "../ui/Checkbox";
import { ContextMenu, type ContextMenuItem } from "../ui/ContextMenu";
import { Spinner } from "../ui/Spinner";

type Props = {
  variant: CardProseVariant;
  entityId: string | null;
  entityName?: string;
  items: WardrobeItem[];
  onImport: (items: WardrobeItem[]) => void;
};

type PanelView = "closed" | "paste" | "review";

type ReviewState = {
  items: ParsedWardrobeImportItem[];
  source: WardrobeJsonImportSource;
  skipped: number;
  truncated: number;
  failedFiles: number;
};

const MIME_TO_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Failed to encode image"));
    };
    reader.onerror = () => reject(reader.error ?? new Error("Failed to encode image"));
    reader.readAsDataURL(blob);
  });
}

function dataUrlToFile(dataUrl: string, index: number): File | null {
  const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl);
  if (!match) return null;
  try {
    const mime = match[1]!.toLowerCase();
    const base64 = match[2]!.replace(/\s+/g, "");
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    const ext = MIME_TO_EXT[mime] ?? "png";
    return new File([bytes], `wardrobe-${index + 1}.${ext}`, { type: mime });
  } catch {
    return null;
  }
}

/** The Wardrobe heading's ⋯ button and the inline import panel shown under it. */
export function useWardrobeTransfer({ variant, entityId, entityName, items, onImport }: Props): {
  menuButton: ReactNode;
  panel: ReactNode;
} {
  const { t } = useTranslation();
  const fileRef = useRef<HTMLInputElement>(null);
  const readSessionRef = useRef(0);
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      readSessionRef.current += 1;
    };
  }, []);
  const latestRef = useRef({ variant, entityId, items, onImport });
  useLayoutEffect(() => {
    latestRef.current = { variant, entityId, items, onImport };
  });

  const [view, setView] = useState<PanelView>("closed");
  const [menu, setMenu] = useState<{ x: number; y: number; keyboard: boolean } | null>(null);
  const [pasteText, setPasteText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [review, setReview] = useState<ReviewState | null>(null);
  const [selectedIndexes, setSelectedIndexes] = useState<Set<number>>(() => new Set());
  const [replaceExisting, setReplaceExisting] = useState(false);

  const pictureCount = useMemo(() => items.reduce((sum, item) => sum + (item.images?.length ?? 0), 0), [items]);
  const existingNameKeys = useMemo(
    () => new Set(items.map((item) => item.name.trim().toLocaleLowerCase()).filter(Boolean)),
    [items],
  );

  const reset = () => {
    readSessionRef.current += 1;
    setView("closed");
    setPasteText("");
    setError("");
    setBusy(false);
    setReview(null);
    setSelectedIndexes(new Set());
    setReplaceExisting(false);
  };

  const handleClose = () => {
    if (busy) return;
    reset();
  };

  const handleExport = async (includePictures: boolean) => {
    if (!items.length || busy) return;
    setBusy(true);
    setError("");
    try {
      let embeddedImages: Map<string, WardrobeExportImage[]> | undefined;
      let failedPictures = 0;
      if (includePictures && pictureCount > 0) {
        embeddedImages = new Map();
        for (const item of items) {
          if (!item.images?.length) continue;
          const converted: WardrobeExportImage[] = [];
          for (const image of item.images) {
            try {
              const apiPath = image.path.startsWith("/api/") ? image.path.slice(4) : image.path;
              const dataUrl = await blobToDataUrl(await api.blob(apiPath));
              converted.push({
                dataUrl,
                caption: image.caption,
                ...(image.asAvatar ? { asAvatar: true } : {}),
                ...(image.avatarCrop ? { avatarCrop: image.avatarCrop } : {}),
                ...(image.notReference ? { notReference: true } : {}),
                ...(image.outfitOnly ? { outfitOnly: true } : {}),
              });
            } catch {
              failedPictures += 1;
            }
          }
          if (converted.length) embeddedImages.set(item.id, converted);
        }
      }

      const payload = buildWardrobeJsonExport(items, embeddedImages);
      const baseName = sanitizeExportFilenamePart(entityName, "wardrobe");
      const filename = `${baseName}-wardrobe.json`;
      const outcome = await downloadJsonFile(payload, filename);
      if (outcome === "saved") {
        if (failedPictures > 0) {
          toast.warning(
            t("ui.cards.wardrobe.transfer.exportPartialPictures", {
              count: items.length,
              failed: failedPictures,
            }),
          );
        } else {
          toast.success(t("ui.cards.wardrobe.transfer.exportSuccess", { count: items.length }));
        }
      }
    } catch {
      toast.error(t("ui.cards.wardrobe.transfer.exportError"));
    } finally {
      setBusy(false);
    }
  };

  const openReview = (parsed: ReviewState) => {
    if (!parsed.items.length) {
      setError(t("ui.cards.wardrobe.transfer.errorEmpty"));
      return;
    }
    setError("");
    setReview(parsed);
    setSelectedIndexes(new Set(parsed.items.map((_, index) => index)));
    setReplaceExisting(false);
    setView("review");
  };

  const handleParseText = (raw: string) => {
    readSessionRef.current += 1;
    const trimmed = raw.trim();
    if (!trimmed) {
      setError(t("ui.cards.wardrobe.transfer.errorEmptyPaste"));
      return;
    }
    const result = parseWardrobeJsonImport(trimmed);
    if (result.error === "invalid_json") {
      setError(t("ui.cards.wardrobe.transfer.errorInvalidJson"));
      return;
    }
    if (result.error === "unrecognized_format") {
      setError(t("ui.cards.wardrobe.transfer.errorUnrecognized"));
      return;
    }
    openReview({
      items: result.items,
      source: result.source,
      skipped: result.skipped,
      truncated: result.truncated,
      failedFiles: 0,
    });
  };

  const handleFiles = async (files: File[]) => {
    if (!files.length || busy) return;
    const session = readSessionRef.current + 1;
    readSessionRef.current = session;
    setError("");
    const combinedItems: ParsedWardrobeImportItem[] = [];
    let skipped = 0;
    let truncated = 0;
    let failedFiles = 0;
    const sources = new Set<WardrobeJsonImportSource>();
    let lastError = "";

    for (const file of files) {
      try {
        const text = await file.text();
        if (readSessionRef.current !== session) return;
        const result = parseWardrobeJsonImport(text);
        if (result.error === "invalid_json") {
          failedFiles += 1;
          lastError = t("ui.cards.wardrobe.transfer.errorInvalidJson");
          continue;
        }
        if (result.error === "unrecognized_format") {
          failedFiles += 1;
          lastError = t("ui.cards.wardrobe.transfer.errorUnrecognized");
          continue;
        }
        sources.add(result.source);
        combinedItems.push(...result.items);
        skipped += result.skipped;
        truncated += result.truncated;
      } catch {
        if (readSessionRef.current !== session) return;
        failedFiles += 1;
        lastError = t("ui.cards.wardrobe.transfer.errorReadFile");
      }
    }

    if (readSessionRef.current !== session) return;
    if (!combinedItems.length) {
      toast.error(lastError || t("ui.cards.wardrobe.transfer.errorEmpty"));
      return;
    }

    const overflow = Math.max(0, combinedItems.length - WARDROBE_ITEMS_MAX);
    openReview({
      items: combinedItems.slice(0, WARDROBE_ITEMS_MAX),
      source: sources.size === 1 ? [...sources][0]! : "generic",
      skipped,
      truncated: truncated + overflow,
      failedFiles,
    });
  };

  const handleCommitImport = async () => {
    if (!review || selectedIndexes.size === 0 || busy) return;
    const startedEntityId = entityId;
    const startedVariant = variant;
    setBusy(true);
    setError("");
    try {
      const picked = review.items.filter((_, index) => selectedIndexes.has(index));
      const initialMode = replaceExisting && items.length > 0 ? "replace" : "append";
      const remainingCapacity =
        initialMode === "replace" ? WARDROBE_ITEMS_MAX : Math.max(0, WARDROBE_ITEMS_MAX - items.length);
      const toImport = picked.slice(0, remainingCapacity);
      const preDroppedForCap = picked.length - toImport.length;
      const built: WardrobeItem[] = [];
      let failedPictures = 0;

      for (const entry of toImport) {
        let uploadedImages: LorebookEntryImage[] | undefined;
        if (entry.images?.length) {
          const images: LorebookEntryImage[] = [];
          for (let imgIndex = 0; imgIndex < entry.images.length; imgIndex += 1) {
            const embedded = entry.images[imgIndex]!;
            const file = dataUrlToFile(embedded.dataUrl, imgIndex);
            if (!file) {
              failedPictures += 1;
              continue;
            }
            try {
              const uploaded = await uploadReferenceImage(file);
              images.push({
                path: uploaded.path,
                caption: embedded.caption,
                ...(embedded.asAvatar ? { asAvatar: true } : {}),
                ...(embedded.avatarCrop ? { avatarCrop: embedded.avatarCrop } : {}),
                ...(embedded.notReference ? { notReference: true } : {}),
                ...(embedded.outfitOnly ? { outfitOnly: true } : {}),
              });
            } catch {
              failedPictures += 1;
            }
          }
          if (images.length) uploadedImages = images;
        }

        const item: WardrobeItem = {
          id: generateClientId(),
          name: entry.name,
          mode: entry.mode,
          prose: entry.prose,
          ...(entry.description ? { description: entry.description } : {}),
          ...(entry.tags?.length ? { tags: entry.tags } : {}),
          ...(entry.triggerTags?.length ? { triggerTags: entry.triggerTags } : {}),
          ...(entry.default ? { default: true } : {}),
          ...(entry.imageTags ? { imageTags: entry.imageTags } : {}),
          ...(entry.imageNegativeTags ? { imageNegativeTags: entry.imageNegativeTags } : {}),
          ...(entry.imageTagsEnabled !== undefined ? { imageTagsEnabled: entry.imageTagsEnabled } : {}),
          ...(uploadedImages ? { images: uploadedImages } : {}),
        };
        built.push(item);
      }

      // Uploads finish asynchronously: guard against card switches and merge against the latest list.
      const current = latestRef.current;
      const ui = useUIStore.getState();
      const activeDetailId = startedVariant === "character" ? ui.characterDetailId : ui.personaDetailId;
      if (!mountedRef.current || current.entityId !== startedEntityId || activeDetailId !== startedEntityId) {
        return;
      }

      const mode = replaceExisting && current.items.length > 0 ? "replace" : "append";
      const merged = mergeImportedWardrobeItems(current.items, built, mode);
      const totalDroppedForCap = preDroppedForCap + merged.droppedForCap;
      const importedCount = built.length - merged.droppedForCap;
      current.onImport(merged.items);

      if (failedPictures > 0) {
        toast.warning(
          t("ui.cards.wardrobe.transfer.importPartialPictures", {
            count: importedCount,
            failed: failedPictures,
          }),
        );
      } else if (totalDroppedForCap > 0) {
        toast.warning(
          t("ui.cards.wardrobe.transfer.importCappedToast", {
            count: importedCount,
            dropped: totalDroppedForCap,
            max: WARDROBE_ITEMS_MAX,
          }),
        );
      } else {
        toast.success(t("ui.cards.wardrobe.transfer.importSuccess", { count: importedCount }));
      }
      reset();
    } catch {
      setError(t("ui.cards.wardrobe.transfer.importError"));
    } finally {
      setBusy(false);
    }
  };

  const selectedCount = selectedIndexes.size;
  const totalReviewCount = review?.items.length ?? 0;
  const allSelected = totalReviewCount > 0 && selectedCount === totalReviewCount;
  const projectedTotal = replaceExisting ? selectedCount : items.length + selectedCount;
  const projectedOverflow = Math.max(0, projectedTotal - WARDROBE_ITEMS_MAX);

  const toggleIndex = (index: number) => {
    setSelectedIndexes((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const toggleAll = () => {
    if (!review) return;
    if (allSelected) setSelectedIndexes(new Set());
    else setSelectedIndexes(new Set(review.items.map((_, index) => index)));
  };

  const openMenu = (event: MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setMenu({ x: rect.right, y: rect.bottom + 4, keyboard: event.detail === 0 });
  };

  const menuItems: ContextMenuItem[] = [
    {
      label: t("ui.cards.wardrobe.transfer.menuImportFile"),
      icon: <FileJson size="0.875rem" />,
      disabled: busy,
      onSelect: () => fileRef.current?.click(),
    },
    {
      label: t("ui.cards.wardrobe.transfer.menuPaste"),
      icon: <ClipboardPaste size="0.875rem" />,
      disabled: busy,
      onSelect: () => {
        readSessionRef.current += 1;
        setError("");
        setView("paste");
      },
    },
    {
      label: t("ui.cards.wardrobe.transfer.exportCardTitle"),
      icon: <Upload size="0.875rem" />,
      disabled: busy || items.length === 0,
      hint: items.length === 0 ? t("ui.cards.wardrobe.transfer.exportCardEmpty") : undefined,
      onSelect: () => void handleExport(false),
    },
    ...(items.length > 0 && pictureCount > 0
      ? [
          {
            label: t("ui.cards.wardrobe.transfer.menuExportWithPictures", { count: pictureCount }),
            icon: <ImageIcon size="0.875rem" />,
            disabled: busy,
            hint: t("ui.cards.wardrobe.transfer.includePicturesHint"),
            onSelect: () => void handleExport(true),
          },
        ]
      : []),
  ];

  const menuLabel = t("ui.cards.wardrobe.transfer.menuLabel");
  const menuButton = (
    <>
      <button
        type="button"
        onClick={openMenu}
        disabled={busy}
        className="mari-editor-action inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg md:min-h-9 md:min-w-9"
        title={menuLabel}
        aria-label={menuLabel}
        aria-haspopup="menu"
        aria-expanded={!!menu}
        data-wardrobe-transfer-menu
      >
        {busy && view === "closed" ? <Spinner size="sm" /> : <MoreHorizontal size="1rem" aria-hidden />}
      </button>
      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          autoFocus={menu.keyboard}
          align="end"
          items={menuItems}
          onClose={() => setMenu(null)}
        />
      )}
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        multiple
        className="hidden"
        onChange={(event) => {
          void handleFiles(Array.from(event.target.files ?? []));
          event.target.value = "";
        }}
      />
    </>
  );

  const errorLine = error ? (
    <p className="rounded-lg bg-[var(--marinara-app-accent-static)]/10 px-3 py-2 text-xs text-[var(--marinara-app-accent-static)] max-sm:text-[13px]">
      {error}
    </p>
  ) : null;

  const panelHeading = (text: string) => (
    <p className="text-sm font-semibold text-[var(--marinara-editor-text,var(--foreground))]">{text}</p>
  );

  const panel =
    view === "paste" ? (
      <div className="mari-editor-panel mari-editor-panel--soft space-y-3 p-3" data-wardrobe-transfer-panel="paste">
        <label htmlFor="wardrobe-json-paste" className="block">
          {panelHeading(t("ui.cards.wardrobe.transfer.pasteLabel"))}
        </label>
        <textarea
          id="wardrobe-json-paste"
          value={pasteText}
          onChange={(event) => setPasteText(event.target.value)}
          rows={6}
          autoFocus
          placeholder={t("ui.cards.wardrobe.transfer.pastePlaceholder")}
          className="mari-editor-field w-full resize-y p-3 font-mono text-base leading-relaxed sm:text-xs"
        />
        {errorLine}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" disabled={busy} onClick={handleClose} className="mari-editor-action">
            {t("chat.delete.dialog.cancel")}
          </button>
          <button
            type="button"
            disabled={busy || !pasteText.trim()}
            onClick={() => handleParseText(pasteText)}
            className="mari-editor-action mari-editor-action--primary"
          >
            {t("ui.cards.wardrobe.transfer.readJson")}
          </button>
        </div>
      </div>
    ) : view === "review" && review ? (
      <div className="mari-editor-panel mari-editor-panel--soft space-y-3 p-3" data-wardrobe-transfer-panel="review">
        {panelHeading(t("ui.cards.wardrobe.transfer.reviewTitle"))}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs max-sm:text-[13px]">
            <span className="text-[var(--muted-foreground)]">
              {review.source === "slurp"
                ? t("ui.cards.wardrobe.transfer.foundFromSlurp", { count: totalReviewCount })
                : review.source === "card"
                  ? t("ui.cards.wardrobe.transfer.foundFromCard", { count: totalReviewCount })
                  : t("ui.cards.wardrobe.transfer.foundCount", { count: totalReviewCount })}
            </span>
            <div className="flex items-center gap-3">
              <span className="font-medium text-[var(--foreground)]">
                {t("ui.cards.wardrobe.transfer.selectedCount", {
                  selected: selectedCount,
                  total: totalReviewCount,
                })}
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={toggleAll}
                className="rounded px-1.5 py-1 font-medium text-[var(--primary)] hover:bg-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              >
                {allSelected ? t("ui.cards.wardrobe.transfer.deselectAll") : t("ui.cards.wardrobe.transfer.selectAll")}
              </button>
            </div>
          </div>

          {(review.skipped > 0 || review.truncated > 0 || review.failedFiles > 0) && (
            <div className="flex items-start gap-2 rounded-lg border border-[var(--border)] bg-[var(--secondary)]/60 px-3 py-2 text-xs text-[var(--muted-foreground)] max-sm:text-[13px]">
              <AlertTriangle size="0.875rem" className="mt-0.5 shrink-0 text-[var(--warning)]" aria-hidden />
              <span>
                {review.failedFiles > 0 &&
                  t("ui.cards.wardrobe.transfer.failedFilesNotice", { count: review.failedFiles })}{" "}
                {review.skipped > 0 && t("ui.cards.wardrobe.transfer.skippedNotice", { count: review.skipped })}{" "}
                {review.truncated > 0 &&
                  t("ui.cards.wardrobe.transfer.truncatedNotice", {
                    count: review.truncated,
                    max: WARDROBE_ITEMS_MAX,
                  })}
              </span>
            </div>
          )}

          <div className="max-h-[24rem] divide-y divide-[var(--border)] overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--secondary)]/30">
            {review.items.map((item, index) => {
              const checked = selectedIndexes.has(index);
              const outfit = item.mode === "outfit";
              const displayName =
                item.name ||
                t(outfit ? "ui.cards.wardrobe.defaultOutfitName" : "ui.cards.wardrobe.defaultTransformationName", {
                  index: index + 1,
                });
              const preview = item.description || item.prose || item.imageTags || "";
              const isDuplicate =
                !replaceExisting &&
                item.name.trim() !== "" &&
                existingNameKeys.has(item.name.trim().toLocaleLowerCase());
              const imageCount = item.images?.length ?? 0;

              return (
                <label
                  key={`${index}-${item.name}`}
                  className={cn(
                    "flex min-h-[52px] cursor-pointer items-start gap-3 px-3 py-2.5 transition-colors hover:bg-[var(--accent)]/60",
                    !checked && "opacity-60",
                  )}
                >
                  <Checkbox checked={checked} disabled={busy} onChange={() => toggleIndex(index)} className="mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-medium text-[var(--foreground)]">{displayName}</span>
                      <span className="shrink-0 rounded-full border border-[var(--border)] px-2 py-0.5 text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
                        {t(outfit ? "ui.cards.wardrobe.modeOutfit" : "ui.cards.wardrobe.modeTransformation")}
                      </span>
                      {imageCount > 0 && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--secondary)] px-2 py-0.5 text-[0.6875rem] text-[var(--muted-foreground)]">
                          <ImageIcon size="0.6875rem" aria-hidden />
                          {imageCount}
                        </span>
                      )}
                      {isDuplicate && (
                        <span className="shrink-0 rounded-full bg-[var(--warning)]/15 px-2 py-0.5 text-[0.6875rem] font-medium text-[var(--warning)]">
                          {t("ui.cards.wardrobe.transfer.alreadyInWardrobe")}
                        </span>
                      )}
                    </div>
                    {preview && (
                      <p className="mt-0.5 truncate text-xs text-[var(--muted-foreground)] max-sm:text-[13px]">
                        {preview}
                      </p>
                    )}
                  </div>
                </label>
              );
            })}
          </div>

          {items.length > 0 && (
            <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/40 px-3 py-2 text-xs max-sm:text-[13px]">
              <Checkbox
                checked={replaceExisting}
                disabled={busy}
                onChange={(event) => setReplaceExisting(event.target.checked)}
              />
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-[var(--foreground)]">
                  {t("ui.cards.wardrobe.transfer.replaceLabel")}
                </span>
                <span className="block text-[0.6875rem] text-[var(--muted-foreground)] max-sm:text-[13px]">
                  {replaceExisting
                    ? t("ui.cards.wardrobe.transfer.replaceHintOn", { count: items.length })
                    : t("ui.cards.wardrobe.transfer.replaceHintOff", { count: items.length })}
                </span>
              </span>
            </label>
          )}

          {projectedOverflow > 0 && (
            <div className="flex items-start gap-2 rounded-lg bg-[var(--warning)]/10 px-3 py-2 text-xs text-[var(--warning)] max-sm:text-[13px]">
              <AlertTriangle size="0.875rem" className="mt-0.5 shrink-0" aria-hidden />
              <span>
                {t("ui.cards.wardrobe.transfer.capWarning", {
                  dropped: projectedOverflow,
                  max: WARDROBE_ITEMS_MAX,
                })}
              </span>
            </div>
          )}

          {errorLine}
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" disabled={busy} onClick={handleClose} className="mari-editor-action">
            {t("chat.delete.dialog.cancel")}
          </button>
          <button
            type="button"
            disabled={busy || selectedCount === 0}
            onClick={() => void handleCommitImport()}
            className="mari-editor-action mari-editor-action--primary inline-flex items-center gap-1.5"
          >
            {busy ? (
              <>
                <Spinner size="sm" />
                {t("ui.cards.wardrobe.transfer.importing")}
              </>
            ) : (
              t("ui.cards.wardrobe.transfer.importSelected", { count: selectedCount })
            )}
          </button>
        </div>
      </div>
    ) : null;

  return { menuButton, panel };
}
