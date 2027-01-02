/**
 * The collapsible "Reference images" panel shared by lorebook entries and wardrobe items (#10096): thumbnails with a
 * caption each, remove, "Add image" with the store's checks (PNG / JPEG / WebP, 5 MB, MAX_LOREBOOK_ENTRY_IMAGES).
 * It owns no saving: the owner uploads the files it is handed and decides when a caption or removal is stored.
 * Extracted from LorebookEntryImages (#9698), whose look and wording it keeps.
 */
import { useEffect, useId, useRef, useState, type ChangeEvent, type FocusEvent, type ReactNode } from "react";
import { ChevronDown, ImagePlus, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { MAX_LOREBOOK_ENTRY_IMAGES, type LorebookEntryImage } from "@marinara-engine/shared";
import { Spinner } from "./Spinner";
import { scrollBehavior } from "../../lib/reduced-motion";
import { HelpTooltip } from "./HelpTooltip";

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
const IMAGE_MAX_BYTES = 5 * 1024 * 1024;

export function ReferenceImagesPanel({
  images,
  label,
  help,
  hint,
  openSignal,
  busy,
  error,
  onError,
  onFiles,
  onCaptionChange,
  onCaptionCommit,
  onRemove,
  onExpandedChange,
  onRetry,
  extraActions,
  renderImageExtra,
}: {
  images: LorebookEntryImage[];
  /** The toggle's name; "Reference images" when left out (the wardrobe says "Images", #10274). */
  label?: string;
  /** What happens to the pictures: when they are sent and to whom. */
  help: string;
  /**
   * A short line outside the dropdown. With it, `help` moves behind a ? next to the toggle (the wardrobe, #10274);
   * without it, `help` shows inside the open panel (lorebook entries).
   */
  hint?: string;
  /** Each new value opens the panel and scrolls it into view (the wardrobe row's avatar slot, #10274). */
  openSignal?: number;
  busy: boolean;
  error: string;
  onError: (error: string) => void;
  /** Files that passed the checks, in the order picked. */
  onFiles: (files: File[]) => void;
  onCaptionChange: (path: string, caption: string) => void;
  /** A caption field lost focus to something outside the panel. */
  onCaptionCommit?: () => void;
  onRemove: (path: string) => void;
  onExpandedChange?: (expanded: boolean) => void;
  /** Shown next to an error when the owner can try saving again. */
  onRetry?: () => void;
  /** Buttons after "Add image" (the lorebook's "Add wardrobe key"). */
  extraActions?: ReactNode;
  /** Owner controls under one picture's caption (the wardrobe's "Only the outfit"). */
  renderImageExtra?: (image: LorebookEntryImage) => ReactNode;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const name = label ?? t("ui.lorebooks.expandeddrawer.images");

  useEffect(() => {
    if (!openSignal) return;
    setExpanded(true);
    const frame = requestAnimationFrame(() =>
      sectionRef.current?.scrollIntoView({ block: "start", behavior: scrollBehavior() }),
    );
    return () => cancelAnimationFrame(frame);
  }, [openSignal]);

  function selectFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length) return;
    if (files.length + images.length > MAX_LOREBOOK_ENTRY_IMAGES)
      return onError(t("ui.lorebooks.expandeddrawer.maxImagesError"));
    if (files.some((file) => file.type && !IMAGE_TYPES.includes(file.type)))
      return onError(t("ui.lorebooks.expandeddrawer.imageTypeError"));
    if (files.some((file) => file.size > IMAGE_MAX_BYTES))
      return onError(t("ui.lorebooks.expandeddrawer.imageTooLarge"));
    onFiles(files);
  }

  function panelBlur(event: FocusEvent<HTMLElement>) {
    if (event.relatedTarget instanceof Node && sectionRef.current?.contains(event.relatedTarget)) return;
    onCaptionCommit?.();
  }

  return (
    <section ref={sectionRef} onBlur={panelBlur} className="mt-3 min-w-0 space-y-2" aria-label={name}>
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={() => {
            setExpanded(!expanded);
            onExpandedChange?.(!expanded);
          }}
          className="flex min-h-11 items-center gap-2 rounded-md px-2 text-xs text-[var(--muted-foreground)] hover:bg-[var(--accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ring)]"
        >
          <ImagePlus size={14} aria-hidden="true" />
          {name}
          {images.length > 0 && <span>({images.length})</span>}
          <ChevronDown size={14} className={expanded ? "rotate-180" : ""} aria-hidden="true" />
        </button>
        {hint && <HelpTooltip text={help} wide />}
      </div>
      {hint && <p className="px-2 text-xs text-[var(--muted-foreground)]">{hint}</p>}
      <div id={panelId} hidden={!expanded}>
        {expanded && (
          <div className="space-y-2">
            {!hint && <p className="text-xs text-[var(--muted-foreground)]">{help}</p>}
            <div className="space-y-2">
              {images.map((image, index) => (
                <div
                  key={image.path}
                  className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg border border-[var(--border)] p-2"
                >
                  <a
                    href={image.path}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ring)]"
                    aria-label={t("lorebook.images.openReference", { number: index + 1 })}
                  >
                    <img
                      src={image.path}
                      alt={image.caption || t("lorebook.images.reference", { number: index + 1 })}
                      width={80}
                      height={80}
                      loading="lazy"
                      className="h-20 w-20 rounded-md object-contain"
                    />
                  </a>
                  <label className="min-w-0 flex-1 basis-32 text-xs">
                    {t("ui.lorebooks.expandeddrawer.imageCaption")}
                    <input
                      type="text"
                      name={`reference-caption-${index + 1}`}
                      autoComplete="off"
                      value={image.caption}
                      maxLength={500}
                      disabled={busy}
                      onChange={(event) => onCaptionChange(image.path, event.target.value)}
                      placeholder={t("ui.lorebooks.expandeddrawer.imageCaptionPlaceholder")}
                      className="mari-editor-field mt-1 w-full pointer-coarse:min-h-11"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={t("ui.lorebooks.expandeddrawer.removeImage")}
                    onPointerDown={(event) => event.preventDefault()}
                    onClick={() => onRemove(image.path)}
                    className="flex min-h-11 min-w-11 items-center justify-center rounded-md text-[var(--muted-foreground)] hover:bg-[var(--accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ring)] disabled:opacity-50"
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                  {renderImageExtra && <div className="basis-full">{renderImageExtra(image)}</div>}
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy || images.length >= MAX_LOREBOOK_ENTRY_IMAGES}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => inputRef.current?.click()}
                className="mari-editor-action pointer-coarse:!min-h-11"
              >
                {busy ? <Spinner size="md" aria-hidden="true" /> : <ImagePlus size={16} aria-hidden="true" />}
                {t("ui.lorebooks.expandeddrawer.addImage")}
              </button>
              {extraActions}
            </div>
            <input ref={inputRef} type="file" accept={IMAGE_TYPES.join(",")} multiple hidden onChange={selectFiles} />
          </div>
        )}
      </div>
      <p role="status" className={busy ? "text-xs text-[var(--muted-foreground)]" : "sr-only"}>
        {busy ? t("lorebook.images.saving") : ""}
      </p>
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-xs text-[var(--destructive)]">
          <span>{error}</span>
          {onRetry && (
            <button
              type="button"
              disabled={busy}
              onClick={onRetry}
              className="mari-editor-action pointer-coarse:!min-h-11"
            >
              {t("lorebook.images.retrySave")}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
