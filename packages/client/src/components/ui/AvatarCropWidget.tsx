// AvatarCropWidget — the crop stage in a panel of its own, with a live circle preview
import { useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Crop, X, ZoomIn, ZoomOut } from "lucide-react";
import type { AvatarCrop, SourceRectAvatarCrop } from "@marinara-engine/shared";
import { cn, getAvatarCropStyle } from "../../lib/utils";
import { useTranslation as useUiTranslation } from "react-i18next";
import { AvatarCropStage, useAvatarCropStage } from "./AvatarCropStage";
import { useDialogFocusScope } from "../../hooks/use-dialog-focus-scope";
import { useBackDismiss } from "../../hooks/use-back-dismiss";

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
  const keysHintId = useId();
  const { stage, reset, previewCrop } = useAvatarCropStage({ src, crop, onChange });

  return (
    <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-4">
      <div className="mari-avatar-crop__head flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--muted-foreground)]">
          <Crop size="0.75rem" />{" "}
          {localizeUi(kind === "image" ? "ui.ui.avatarcropwidget.imageCrop" : "ui.ui.avatarcropwidget.avatarCrop")}
        </span>
        <div className="mari-avatar-crop__actions flex items-center gap-1.5">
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
        )}{" "}
        <span id={keysHintId}>{localizeUi("ui.ui.avatarcropwidget.keysHint")}</span>
      </p>

      <div className="flex gap-4 max-md:flex-col max-md:items-center">
        {/* On phones the stage fills the editor's width, so it trims the touch
            targets sideways at the gutter instead of letting them scroll the
            editor sideways. */}
        <AvatarCropStage stage={stage} alt={alt} keysHintId={keysHintId} className="max-md:overflow-x-clip" />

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

const FULL_VIEW_MAX_SCALE = 6;
// A tap or click moves less than this (px) between down and up; anything longer is a pan.
const FULL_VIEW_TAP_SLOP = 6;

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

type FullViewTransform = { scale: number; x: number; y: number };

/**
 * The picture opened large, fitted to the screen. It zooms toward the pointer with a click or tap (again to fit),
 * the wheel, a pinch, or the + and - buttons, and pans by dragging while zoomed. The backdrop, the close button,
 * Escape and the system back gesture close it.
 */
export function FullImageView({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const { t: localizeUi } = useUiTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const [view, setView] = useState<FullViewTransform>({ scale: 1, x: 0, y: 0 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const gestureRef = useRef<{
    start: FullViewTransform;
    startX: number;
    startY: number;
    startDistance: number;
    moved: boolean;
  } | null>(null);
  useDialogFocusScope(true, containerRef);
  useBackDismiss(true, onClose);

  /** Keeps the zoomed picture covering its side of the screen: no panning past an edge, centred when it fits. */
  const clampView = (next: FullViewTransform): FullViewTransform => {
    const image = imageRef.current;
    const scale = clamp(next.scale, 1, FULL_VIEW_MAX_SCALE);
    if (!image || scale === 1) return { scale, x: 0, y: 0 };
    const maxX = Math.max(0, (image.offsetWidth * scale - window.innerWidth) / 2);
    const maxY = Math.max(0, (image.offsetHeight * scale - window.innerHeight) / 2);
    return { scale, x: clamp(next.x, -maxX, maxX), y: clamp(next.y, -maxY, maxY) };
  };

  /** Zooms to `scale` keeping the screen point (clientX, clientY) over the same spot of the picture. */
  const zoomAt = (from: FullViewTransform, scale: number, clientX: number, clientY: number) => {
    const image = imageRef.current;
    if (!image) return from;
    const nextScale = clamp(scale, 1, FULL_VIEW_MAX_SCALE);
    // The untransformed picture is centred in the screen; transforms run from its centre.
    const centerX = window.innerWidth / 2;
    const centerY = window.innerHeight / 2;
    const localX = (clientX - centerX - from.x) / from.scale;
    const localY = (clientY - centerY - from.y) / from.scale;
    return clampView({
      scale: nextScale,
      x: clientX - centerX - nextScale * localX,
      y: clientY - centerY - nextScale * localY,
    });
  };

  /** One click or tap: in to the picture's own pixels (at least 2x), or back to fit. */
  const toggleZoom = (clientX: number, clientY: number) => {
    const current = viewRef.current;
    if (current.scale > 1) {
      setView({ scale: 1, x: 0, y: 0 });
      return;
    }
    const image = imageRef.current;
    const natural = image && image.offsetWidth > 0 ? image.naturalWidth / image.offsetWidth : 2;
    setView(zoomAt(current, clamp(Math.max(2, natural), 2, 4), clientX, clientY));
  };

  const zoomBy = (factor: number) => {
    setView((current) => zoomAt(current, current.scale * factor, window.innerWidth / 2, window.innerHeight / 2));
  };

  const pointerDistance = () => {
    const [a, b] = [...pointersRef.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };

  const zoomed = view.scale > 1;

  return createPortal(
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={localizeUi("ui.chat.chatimagelightbox.imagePreview")}
      tabIndex={-1}
      className="fixed inset-0 z-[10000] flex items-center justify-center overflow-hidden bg-black/80"
      onClick={onClose}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        } else if (event.key === "+" || event.key === "=") {
          zoomBy(1.5);
        } else if (event.key === "-") {
          zoomBy(1 / 1.5);
        } else if (event.key === "0") {
          setView({ scale: 1, x: 0, y: 0 });
        }
      }}
      onWheel={(event) => {
        if (event.deltaY === 0) return;
        const factor = Math.exp(-event.deltaY * (event.deltaMode === 1 ? 0.05 : 0.002));
        setView((current) => zoomAt(current, current.scale * factor, event.clientX, event.clientY));
      }}
    >
      <img
        ref={imageRef}
        src={src}
        alt={alt}
        draggable={false}
        className={cn(
          "max-h-[85vh] max-w-[90vw] select-none rounded-lg object-contain shadow-2xl",
          zoomed ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in",
          !gestureRef.current && "transition-transform duration-150 ease-out motion-reduce:transition-none",
        )}
        style={{
          transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`,
          // The picture takes every touch gesture (pinch, pan, tap), so the page never scrolls or zooms behind it.
          touchAction: "none",
        }}
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture?.(event.pointerId);
          pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
          gestureRef.current = {
            start: viewRef.current,
            startX: event.clientX,
            startY: event.clientY,
            startDistance: pointerDistance(),
            moved: pointersRef.current.size > 1 || (gestureRef.current?.moved ?? false),
          };
        }}
        onPointerMove={(event) => {
          const gesture = gestureRef.current;
          if (!gesture || !pointersRef.current.has(event.pointerId)) return;
          pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
          if (pointersRef.current.size >= 2) {
            const distance = pointerDistance();
            if (gesture.startDistance <= 0) return;
            const [a, b] = [...pointersRef.current.values()];
            gesture.moved = true;
            setView(
              zoomAt(
                gesture.start,
                (gesture.start.scale * distance) / gesture.startDistance,
                (a!.x + b!.x) / 2,
                (a!.y + b!.y) / 2,
              ),
            );
            return;
          }
          const dx = event.clientX - gesture.startX;
          const dy = event.clientY - gesture.startY;
          if (!gesture.moved && Math.hypot(dx, dy) < FULL_VIEW_TAP_SLOP) return;
          gesture.moved = true;
          if (gesture.start.scale > 1) {
            setView(clampView({ ...gesture.start, x: gesture.start.x + dx, y: gesture.start.y + dy }));
          }
        }}
        onPointerUp={(event) => {
          const gesture = gestureRef.current;
          pointersRef.current.delete(event.pointerId);
          if (pointersRef.current.size > 0) {
            // A pinch lifted one finger: the other carries on as a pan from here.
            const [rest] = [...pointersRef.current.values()];
            gestureRef.current = {
              start: viewRef.current,
              startX: rest!.x,
              startY: rest!.y,
              startDistance: 0,
              moved: true,
            };
            return;
          }
          gestureRef.current = null;
          if (gesture && !gesture.moved) toggleZoom(event.clientX, event.clientY);
        }}
        onPointerCancel={(event) => {
          pointersRef.current.delete(event.pointerId);
          if (pointersRef.current.size === 0) gestureRef.current = null;
        }}
      />
      <div className="absolute right-[max(0.75rem,var(--mari-safe-area-inset-right))] top-3 flex items-center gap-1.5">
        <button
          type="button"
          aria-label={localizeUi("ui.game.mapzoomcontrols.zoomOut")}
          title={localizeUi("ui.game.mapzoomcontrols.zoomOut")}
          disabled={!zoomed}
          className="rounded-lg bg-black/60 p-2 text-white transition-colors disabled:opacity-40 max-sm:p-3 [@media(hover:hover)]:hover:bg-black/80"
          onClick={(event) => {
            event.stopPropagation();
            zoomBy(1 / 1.5);
          }}
        >
          <ZoomOut size="1rem" />
        </button>
        <button
          type="button"
          aria-label={localizeUi("ui.game.mapzoomcontrols.zoomIn")}
          title={localizeUi("ui.game.mapzoomcontrols.zoomIn")}
          disabled={view.scale >= FULL_VIEW_MAX_SCALE}
          className="rounded-lg bg-black/60 p-2 text-white transition-colors disabled:opacity-40 max-sm:p-3 [@media(hover:hover)]:hover:bg-black/80"
          onClick={(event) => {
            event.stopPropagation();
            zoomBy(1.5);
          }}
        >
          <ZoomIn size="1rem" />
        </button>
        <button
          type="button"
          aria-label={localizeUi("ui.chat.chatimagelightbox.closeImage")}
          title={localizeUi("ui.chat.chatimagelightbox.closeImage")}
          className="rounded-lg bg-black/60 p-2 text-white transition-colors max-sm:p-3 [@media(hover:hover)]:hover:bg-black/80"
        >
          <X size="1rem" />
        </button>
      </div>
    </div>,
    document.body,
  );
}
