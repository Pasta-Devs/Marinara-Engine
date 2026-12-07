// ──────────────────────────────────────────────
// AvatarCropWidget — square crop selector for circle avatars
// ──────────────────────────────────────────────
// The user drags a square selection over the source image to pick exactly which
// region becomes the avatar. The crop is stored as a region of the SOURCE image
// (normalized to source dimensions), so the original avatar file is never
// rewritten — Roleplay full-image side panels keep showing the untouched portrait.
//
// Render contract (`getAvatarCropStyle` in `lib/utils.ts`): a saved AvatarCrop
// produces an absolutely-positioned `<img>` inside an `overflow:hidden;
// position:relative` container, sized so the crop rectangle maps onto the
// container's full area. Square-in-source-pixels crops survive any source aspect
// ratio without distortion.
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Crop, X, ZoomIn, ZoomOut } from "lucide-react";
import type { AvatarCrop, SourceRectAvatarCrop } from "@marinara-engine/shared";
import { cn, getAvatarCropStyle, isLegacyAvatarCrop } from "../../lib/utils";
import { useTranslation as useUiTranslation } from "react-i18next";
import { useDialogFocusScope } from "../../hooks/use-dialog-focus-scope";
import { defaultCropPx, keyboardCropStep, MIN_CROP_SIZE_PX, type CropPx } from "../../lib/avatar-default-crop";
import { useBackDismiss } from "../../hooks/use-back-dismiss";

type DragHandle = "pan" | "tl" | "tr" | "bl" | "br";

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

const MIN_CROP_PX = MIN_CROP_SIZE_PX;

/** Drawn size of a corner handle. */
const HANDLE_VISUAL_PX = 16;
/** Touch target around it — the usual 44px mobile minimum. */
const HANDLE_TOUCH_PX = 44;
/** Clear space around the image, so a crop that reaches the image edge (the
 *  default for square images) still shows its whole frame and corner handles. */
const STAGE_GUTTER_PX = 12;
// The image gives up the gutter, so the widget keeps its 360px footprint.
const MAX_DISPLAY_W = 360 - 2 * STAGE_GUTTER_PX;
const MAX_DISPLAY_H = 360 - 2 * STAGE_GUTTER_PX;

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
  const imgRef = useRef<HTMLImageElement>(null);
  const [imgRect, setImgRect] = useState<{ w: number; h: number } | null>(null);
  const [cropPx, setCropPx] = useState<CropPx | null>(null);
  const [showFullView, setShowFullView] = useState(false);
  const keysHintId = useId();

  const dragRef = useRef<{
    handle: DragHandle;
    startX: number;
    startY: number;
    startCrop: CropPx;
  } | null>(null);

  // Initialize / reinitialize when source changes
  useEffect(() => {
    setImgRect(null);
    setCropPx(null);
  }, [src]);

  // Cached images are the dominant case in practice (the persona/character
  // panel just rendered a thumbnail of the same URL), and the browser fires
  // the `load` event so quickly that React's onLoad listener can miss it
  // even with `key={src}` forcing a remount. After every render, if the IMG
  // is already complete and we haven't initialized yet, run handleImgLoad
  // ourselves. The `imgRect == null` guard makes this a no-op once initialized.
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0 && imgRect === null) {
      handleImgLoad();
    }
  });

  // Re-sync the local overlay when the parent's `crop` prop changes for the
  // SAME source (e.g. parent reloaded form data, or the saved crop arrived
  // late after initial mount). Without this, late-arriving crop data would be
  // silently replaced by the default centered max-square on first interaction.
  // Skip while a drag is in flight so the user's in-progress edit isn't wiped
  // by their own onChange roundtrip — the drag handler keeps cropPx in sync
  // during the drag, and the parent's crop already mirrors that.
  useEffect(() => {
    if (!imgRect || dragRef.current) return;
    const { w, h } = imgRect;
    if (crop && !isLegacyAvatarCrop(crop)) {
      const size = clamp(crop.srcWidth * w, MIN_CROP_PX, Math.min(w, h));
      setCropPx({
        x: clamp(crop.srcX * w, 0, w - size),
        y: clamp(crop.srcY * h, 0, h - size),
        size,
      });
      return;
    }
    // Legacy crop OR null → the default square (centred, near the top of a tall picture). Legacy data still
    // renders correctly via getAvatarCropStyle's transform path; the cropper overlay just shows a fresh selection
    // the user can adjust.
    setCropPx(defaultCropPx(w, h));
  }, [crop, imgRect]);

  const emitFromPx = (px: CropPx, w: number, h: number) => {
    onChange({
      srcX: px.x / w,
      srcY: px.y / h,
      srcWidth: px.size / w,
      srcHeight: px.size / h,
    });
  };

  const handleImgLoad = () => {
    const img = imgRef.current;
    if (!img) return;
    // Compute display dimensions: fit inside MAX_DISPLAY_W x MAX_DISPLAY_H,
    // never upscale past natural size. Canvas matches these dims so cropPx
    // coords are also image-pixel coords (in the displayed scale).
    const natW = img.naturalWidth || 1;
    const natH = img.naturalHeight || 1;
    const scale = Math.min(MAX_DISPLAY_W / natW, MAX_DISPLAY_H / natH, 1);
    const w = natW * scale;
    const h = natH * scale;
    setImgRect({ w, h });

    // Init crop overlay from saved value when possible. Legacy crops convert
    // to "centered max square" because the legacy zoom/pan model can't be
    // losslessly mapped without a render-time round-trip; the user can re-crop
    // precisely once the editor opens.
    let initial: CropPx;
    if (crop && !isLegacyAvatarCrop(crop)) {
      initial = {
        x: crop.srcX * w,
        y: crop.srcY * h,
        // srcWidth and srcHeight refer to the same square in source pixels by
        // design, so scaling either one through the displayed dim gives the
        // same value. Trust srcWidth as canonical.
        size: crop.srcWidth * w,
      };
    } else {
      initial = defaultCropPx(w, h);
    }
    setCropPx(initial);
    // Intentionally DO NOT emit on init: opening the editor on an existing
    // avatar shouldn't dirty the form. The first actual drag / corner-resize /
    // reset is what commits the (possibly identical) value upstream. Live
    // preview still reads cropPx so it stays in sync with the overlay.
  };

  const onPointerDown = (e: React.PointerEvent, handle: DragHandle) => {
    if (!cropPx || !imgRect) return;
    e.preventDefault();
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: { ...cropPx },
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d || !imgRect) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    const W = imgRect.w;
    const H = imgRect.h;
    const start = d.startCrop;
    let next: CropPx;

    if (d.handle === "pan") {
      next = {
        size: start.size,
        x: clamp(start.x + dx, 0, W - start.size),
        y: clamp(start.y + dy, 0, H - start.size),
      };
    } else {
      // Corner resize, square-locked. The opposite corner is the anchor; the
      // dragged corner moves freely; the new size is the smaller of the two
      // available dimensions so the square always fits inside the canvas.
      const startTL = { x: start.x, y: start.y };
      const startBR = { x: start.x + start.size, y: start.y + start.size };
      next = resizeCorner(d.handle, startTL, startBR, dx, dy, W, H);
    }

    setCropPx(next);
    emitFromPx(next, W, H);
  };

  const onPointerUp = () => {
    dragRef.current = null;
  };

  const reset = () => {
    if (!imgRect) return;
    const next = defaultCropPx(imgRect.w, imgRect.h);
    setCropPx(next);
    emitFromPx(next, imgRect.w, imgRect.h);
  };

  // The keyboard's way to crop (QC panel 5, p7-11): with the square focused, arrows move it and Shift+arrows
  // resize it (Right / Down larger, Left / Up smaller, from its top-left corner).
  const onCropKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!cropPx || !imgRect) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = keyboardCropStep(cropPx, imgRect.w, imgRect.h, event.key, event.shiftKey);
    if (!next) return;
    event.preventDefault();
    setCropPx(next);
    emitFromPx(next, imgRect.w, imgRect.h);
  };

  // Live preview reads cropPx (instant) rather than the saved crop prop, so the
  // preview stays in sync with the overlay even between onChange ticks.
  const previewCrop: SourceRectAvatarCrop | null =
    imgRect && cropPx
      ? {
          srcX: cropPx.x / imgRect.w,
          srcY: cropPx.y / imgRect.h,
          srcWidth: cropPx.size / imgRect.w,
          srcHeight: cropPx.size / imgRect.h,
        }
      : null;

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
        {/* Crop stage — a gutter around the image so the frame and corner
            handles are never clipped at the image edge (#7323). Only the image
            and its dimming are clipped; the inner box is sized to the displayed
            image exactly, so overlay coords are also image coords. On phones the
            stage fills the editor's width, so it trims the touch targets sideways
            at the gutter instead of letting them scroll the editor sideways. */}
        <div className="select-none max-md:overflow-x-clip" style={{ padding: STAGE_GUTTER_PX }}>
          <div
            className="relative"
            style={{
              width: imgRect?.w ?? MAX_DISPLAY_W,
              height: imgRect?.h ?? MAX_DISPLAY_H,
            }}
          >
            <div className="absolute inset-0 overflow-hidden rounded-lg bg-black/40">
              {/* key={src} forces remount when the source changes (e.g. switching
                  between personas/characters in the editor). Without this, only the
                  `src` attribute updates on the existing element, and if the new
                  image is already in browser cache the `load` event never fires for
                  React's onLoad listener — so `handleImgLoad` doesn't run and the
                  crop overlay never initializes. */}
              <img
                key={src}
                ref={imgRef}
                src={src}
                alt={alt}
                onLoad={handleImgLoad}
                draggable={false}
                className="block h-full w-full"
                style={{ objectFit: "fill" }}
              />
              {cropPx && imgRect && (
                <div
                  className="pointer-events-none absolute"
                  style={{
                    left: cropPx.x,
                    top: cropPx.y,
                    width: cropPx.size,
                    height: cropPx.size,
                    boxShadow: "0 0 0 9999px rgba(0,0,0,0.55)",
                  }}
                />
              )}
            </div>
            {cropPx && imgRect && (
              <div
                data-avatar-crop-frame=""
                role="group"
                tabIndex={0}
                aria-label={localizeUi("ui.ui.avatarcropwidget.cropArea")}
                aria-describedby={keysHintId}
                onKeyDown={onCropKeyDown}
                className="absolute touch-none focus-visible:outline-offset-2 focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                style={{
                  left: cropPx.x,
                  top: cropPx.y,
                  width: cropPx.size,
                  height: cropPx.size,
                  outline: "2px solid white",
                  cursor: "move",
                }}
                onPointerDown={(e) => onPointerDown(e, "pan")}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
              >
                <CornerHandle
                  pos="tl"
                  onPointerDown={(e) => onPointerDown(e, "tl")}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                />
                <CornerHandle
                  pos="tr"
                  onPointerDown={(e) => onPointerDown(e, "tr")}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                />
                <CornerHandle
                  pos="bl"
                  onPointerDown={(e) => onPointerDown(e, "bl")}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                />
                <CornerHandle
                  pos="br"
                  onPointerDown={(e) => onPointerDown(e, "br")}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                />
              </div>
            )}
          </div>
        </div>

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

function CornerHandle({
  pos,
  onPointerDown,
  onPointerMove,
  onPointerUp,
}: {
  pos: "tl" | "tr" | "bl" | "br";
  onPointerDown: (e: React.PointerEvent) => void;
  onPointerMove: (e: React.PointerEvent) => void;
  onPointerUp: () => void;
}) {
  // The visible square stays small, but a 16px target is roughly 4mm on a phone
  // and misses far more often than it hits. Wrap it in a 44px transparent target
  // (the standard mobile minimum) that reaches mostly *outward* from the crop
  // corner: it intrudes only `HANDLE_VISUAL_PX / 2` into the crop box, so the
  // four corners cannot swallow the pan area even at `MIN_CROP_PX`. The crop
  // stage does not clip it, so it stays whole at the image edge too (on phones
  // the stage trims its sideways reach to the gutter; the drawn square fits).
  const inset = HANDLE_TOUCH_PX - HANDLE_VISUAL_PX / 2;
  const cursorByPos = { tl: "nwse-resize", tr: "nesw-resize", bl: "nesw-resize", br: "nwse-resize" } as const;
  const targetByPos: Record<typeof pos, React.CSSProperties> = {
    tl: { top: -inset, left: -inset },
    tr: { top: -inset, right: -inset },
    bl: { bottom: -inset, left: -inset },
    br: { bottom: -inset, right: -inset },
  };
  // Pin the visible square to the target's crop-facing corner, so it lands where
  // it has always been drawn.
  const squareByPos: Record<typeof pos, React.CSSProperties> = {
    tl: { bottom: 0, right: 0 },
    tr: { bottom: 0, left: 0 },
    bl: { top: 0, right: 0 },
    br: { top: 0, left: 0 },
  };
  return (
    <div
      style={{
        position: "absolute",
        width: HANDLE_TOUCH_PX,
        height: HANDLE_TOUCH_PX,
        // Without this the WebView can claim the gesture as a scroll before the
        // pointer capture in `onPointerDown` takes effect.
        touchAction: "none",
        ...targetByPos[pos],
        cursor: cursorByPos[pos],
      }}
      onPointerDown={(e) => {
        e.stopPropagation();
        onPointerDown(e);
      }}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <div
        data-avatar-crop-handle={pos}
        style={{
          position: "absolute",
          width: HANDLE_VISUAL_PX,
          height: HANDLE_VISUAL_PX,
          background: "white",
          border: "1px solid black",
          borderRadius: 2,
          ...squareByPos[pos],
        }}
      />
    </div>
  );
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function resizeCorner(
  handle: Exclude<DragHandle, "pan">,
  startTL: { x: number; y: number },
  startBR: { x: number; y: number },
  dx: number,
  dy: number,
  W: number,
  H: number,
): CropPx {
  // Each corner anchors the OPPOSITE corner and moves freely. The square's new
  // size is the smaller of the two distances from anchor to dragged-pointer
  // (so the square stays inside the canvas), then clamped to canvas bounds and
  // a minimum size.
  if (handle === "br") {
    const px = startBR.x + dx;
    const py = startBR.y + dy;
    const size = clamp(Math.min(px - startTL.x, py - startTL.y), MIN_CROP_PX, Math.min(W - startTL.x, H - startTL.y));
    return { x: startTL.x, y: startTL.y, size };
  }
  if (handle === "tl") {
    const px = startTL.x + dx;
    const py = startTL.y + dy;
    const size = clamp(Math.min(startBR.x - px, startBR.y - py), MIN_CROP_PX, Math.min(startBR.x, startBR.y));
    return { x: startBR.x - size, y: startBR.y - size, size };
  }
  if (handle === "tr") {
    const anchor = { x: startTL.x, y: startBR.y };
    const px = startBR.x + dx;
    const py = startTL.y + dy;
    const size = clamp(Math.min(px - anchor.x, anchor.y - py), MIN_CROP_PX, Math.min(W - anchor.x, anchor.y));
    return { x: anchor.x, y: anchor.y - size, size };
  }
  // bl
  const anchor = { x: startBR.x, y: startTL.y };
  const px = startTL.x + dx;
  const py = startBR.y + dy;
  const size = clamp(Math.min(anchor.x - px, py - anchor.y), MIN_CROP_PX, Math.min(anchor.x, H - anchor.y));
  return { x: anchor.x - size, y: anchor.y, size };
}

