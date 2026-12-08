/**
 * Wardrobe JSON import & export modal (#10416).
 * Precedents:
 * - Two-card choice surface: `components/ui/ExportFormatDialog.tsx`
 * - JSON file dropzone: `components/modals/ImportLorebookModal.tsx`
 * - Review checklist: NovelAI metadata import checklist (all items selected by default, uncheck to skip)
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, Download, FileJson, Image as ImageIcon, Upload, X } from "lucide-react";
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
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_QUIET, SHEET_BUTTON_SECONDARY } from "../ui/neutral-surface-styles";
import { Spinner } from "../ui/Spinner";
import { Tabs } from "../ui/Tabs";

type Props = {
  open: boolean;
  onClose: () => void;
  variant: CardProseVariant;
  entityId: string | null;
  entityName?: string;
  items: WardrobeItem[];
  onImport: (items: WardrobeItem[]) => void;
};

type ModalView = "choose" | "import-source" | "import-review";
type SourceTab = "file" | "paste";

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

export function WardrobeImportExportModal({ open, onClose, variant, entityId, entityName, items, onImport }: Props) {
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

  const [view, setView] = useState<ModalView>("choose");
  const [includePictures, setIncludePictures] = useState(false);
  const [sourceTab, setSourceTab] = useState<SourceTab>("file");
  const [pasteText, setPasteText] = useState("");
  const [dragOver, setDragOver] = useState(false);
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
    setView("choose");
    setIncludePictures(false);
    setSourceTab("file");
    setPasteText("");
    setDragOver(false);
    setError("");
    setBusy(false);
    setReview(null);
    setSelectedIndexes(new Set());
    setReplaceExisting(false);
  };

  const handleClose = () => {
    if (busy) return;
    reset();
    onClose();
  };

  const handleExport = async () => {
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
        reset();
        onClose();
      }
    } catch {
      setError(t("ui.cards.wardrobe.transfer.exportError"));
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
    setView("import-review");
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
      setError(lastError || t("ui.cards.wardrobe.transfer.errorEmpty"));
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
      onClose();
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

  const title =
    view === "choose"
      ? t("ui.cards.wardrobe.transfer.title")
      : view === "import-source"
        ? t("ui.cards.wardrobe.transfer.importTitle")
        : t("ui.cards.wardrobe.transfer.reviewTitle");

  const footer =
    view === "choose" ? (
      <button type="button" onClick={handleClose} disabled={busy} className={SHEET_BUTTON_QUIET}>
        <X size="0.75rem" aria-hidden />
        {t("chat.delete.dialog.cancel")}
      </button>
    ) : view === "import-source" ? (
      <>
        {sourceTab === "paste" && (
          <button
            type="button"
            disabled={busy || !pasteText.trim()}
            onClick={() => handleParseText(pasteText)}
            className={SHEET_BUTTON_PRIMARY}
          >
            {t("ui.cards.wardrobe.transfer.readJson")}
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            readSessionRef.current += 1;
            setError("");
            setView("choose");
          }}
          className={SHEET_BUTTON_SECONDARY}
        >
          <ArrowLeft size="0.8125rem" aria-hidden />
          {t("ui.cards.wardrobe.transfer.back")}
        </button>
      </>
    ) : (
      <>
        <button
          type="button"
          disabled={busy || selectedCount === 0}
          onClick={() => void handleCommitImport()}
          className={SHEET_BUTTON_PRIMARY}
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
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            readSessionRef.current += 1;
            setError("");
            setView("import-source");
          }}
          className={SHEET_BUTTON_SECONDARY}
        >
          <ArrowLeft size="0.8125rem" aria-hidden />
          {t("ui.cards.wardrobe.transfer.back")}
        </button>
      </>
    );

  return (
    <Modal
      open={open}
      onClose={handleClose}
      closeDisabled={busy}
      pullToClose={view === "choose" && !busy}
      title={title}
      width="max-w-lg"
      closeButtonClassName="max-sm:hidden"
      footer={footer}
    >
      {view === "choose" && (
        <div className="space-y-4">
          <p className="text-xs leading-relaxed text-[var(--muted-foreground)] max-sm:text-[13px]">
            {t("ui.cards.wardrobe.transfer.chooseDescription")}
          </p>
          {/* Precedent: ExportFormatDialog.tsx 2-column card-tile choices */}
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setError("");
                setView("import-source");
              }}
              className={cn(
                "group flex min-h-[8.5rem] flex-col items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/55 p-4 text-left transition-all",
                "hover:border-[var(--primary)]/45 hover:bg-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/35",
              )}
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--card)] text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors group-hover:text-[var(--primary)]">
                <Download size="1.05rem" aria-hidden />
              </span>
              <span>
                <span className="block text-sm font-semibold text-[var(--foreground)]">
                  {t("ui.cards.wardrobe.transfer.importCardTitle")}
                </span>
                <span className="mt-1 block text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)] max-sm:text-[13px]">
                  {t("ui.cards.wardrobe.transfer.importCardDescription")}
                </span>
              </span>
            </button>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={busy || items.length === 0}
                onClick={() => void handleExport()}
                className={cn(
                  "group flex min-h-[8.5rem] flex-1 flex-col items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/55 p-4 text-left transition-all",
                  items.length === 0
                    ? "cursor-not-allowed opacity-55"
                    : "hover:border-[var(--primary)]/45 hover:bg-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/35",
                )}
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--card)] text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors group-hover:text-[var(--primary)]">
                  {busy ? <Spinner size="sm" /> : <Upload size="1.05rem" aria-hidden />}
                </span>
                <span>
                  <span className="block text-sm font-semibold text-[var(--foreground)]">
                    {busy ? t("ui.cards.wardrobe.transfer.exporting") : t("ui.cards.wardrobe.transfer.exportCardTitle")}
                  </span>
                  <span className="mt-1 block text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)] max-sm:text-[13px]">
                    {items.length === 0
                      ? t("ui.cards.wardrobe.transfer.exportCardEmpty")
                      : t("ui.cards.wardrobe.transfer.exportCardDescription", { count: items.length })}
                  </span>
                </span>
              </button>

              {items.length > 0 && pictureCount > 0 && (
                <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--secondary)]/40 px-3 py-2 text-xs max-sm:text-[13px]">
                  <Checkbox
                    checked={includePictures}
                    disabled={busy}
                    onChange={(event) => setIncludePictures(event.target.checked)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-[var(--foreground)]">
                      {t("ui.cards.wardrobe.transfer.includePictures", { count: pictureCount })}
                    </span>
                    <span className="block text-[0.6875rem] text-[var(--muted-foreground)] max-sm:text-[13px]">
                      {t("ui.cards.wardrobe.transfer.includePicturesHint")}
                    </span>
                  </span>
                </label>
              )}
            </div>
          </div>

          {error && (
            <p className="rounded-lg bg-[var(--marinara-app-accent-static)]/10 px-3 py-2 text-xs text-[var(--marinara-app-accent-static)] max-sm:text-[13px]">
              {error}
            </p>
          )}
        </div>
      )}

      {view === "import-source" && (
        <div className="space-y-4">
          <Tabs
            variant="pill"
            label={t("ui.cards.wardrobe.transfer.sourceTabsLabel")}
            value={sourceTab}
            onChange={(next) => {
              readSessionRef.current += 1;
              setSourceTab(next as SourceTab);
              setError("");
            }}
            items={[
              { id: "file", label: t("ui.cards.wardrobe.transfer.tabFile") },
              { id: "paste", label: t("ui.cards.wardrobe.transfer.tabPaste") },
            ]}
          />

          {sourceTab === "file" ? (
            <>
              <div
                onDrop={(event) => {
                  event.preventDefault();
                  setDragOver(false);
                  void handleFiles(Array.from(event.dataTransfer.files));
                }}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onClick={() => fileRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    fileRef.current?.click();
                  }
                }}
                className={cn(
                  "flex cursor-pointer flex-col items-center gap-3 rounded-xl border-2 border-dashed p-8 text-center transition-all",
                  dragOver
                    ? "border-[var(--primary)] bg-[var(--primary)]/10"
                    : "border-[var(--border)] hover:border-[var(--muted-foreground)] hover:bg-[var(--secondary)]/50",
                )}
              >
                <Download
                  size="2rem"
                  className={dragOver ? "text-[var(--primary)]" : "text-[var(--muted-foreground)]"}
                  aria-hidden
                />
                <div>
                  <p className="text-sm font-medium">{t("ui.cards.wardrobe.transfer.dropzoneTitle")}</p>
                  <p className="mt-1 text-xs text-[var(--muted-foreground)] max-sm:text-[13px]">
                    {t("ui.cards.wardrobe.transfer.dropzoneHint")}
                  </p>
                </div>
                <span className="flex items-center gap-1 rounded-full bg-[var(--secondary)] px-2.5 py-1 text-xs text-[var(--muted-foreground)]">
                  <FileJson size="0.75rem" aria-hidden /> {t("ui.modals.importcharactermodal.json")}
                </span>
              </div>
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
          ) : (
            <div className="space-y-2">
              <label
                htmlFor="wardrobe-json-paste"
                className="block text-xs font-medium text-[var(--foreground)] max-sm:text-[13px]"
              >
                {t("ui.cards.wardrobe.transfer.pasteLabel")}
              </label>
              <textarea
                id="wardrobe-json-paste"
                value={pasteText}
                onChange={(event) => setPasteText(event.target.value)}
                rows={8}
                placeholder={t("ui.cards.wardrobe.transfer.pastePlaceholder")}
                className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-3 font-mono text-base leading-relaxed outline-none placeholder:text-[var(--muted-foreground)]/50 focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20 sm:text-xs"
              />
            </div>
          )}

          {error && (
            <p className="rounded-lg bg-[var(--marinara-app-accent-static)]/10 px-3 py-2 text-xs text-[var(--marinara-app-accent-static)] max-sm:text-[13px]">
              {error}
            </p>
          )}
        </div>
      )}

      {view === "import-review" && review && (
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

          <div className="max-h-[42vh] divide-y divide-[var(--border)] overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--secondary)]/30">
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

          {error && (
            <p className="rounded-lg bg-[var(--marinara-app-accent-static)]/10 px-3 py-2 text-xs text-[var(--marinara-app-accent-static)] max-sm:text-[13px]">
              {error}
            </p>
          )}
        </div>
      )}
    </Modal>
  );
}
