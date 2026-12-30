// AvatarCropStage — a picture with a square on it that picks what an avatar shows
// The user drags a square selection over the source image to pick exactly which
// region becomes the avatar. The crop is stored as a region of the SOURCE image
// (normalized to source dimensions), so the original avatar file is never
// rewritten — Roleplay full-image side panels keep showing the untouched portrait.
//
// `useAvatarCropStage` holds the square and reads and writes the crop; `AvatarCropStage`
// draws the picture, its dimming, the square and the corner handles. AvatarCropWidget
// puts its own buttons around it.
//
// Render contract (`getAvatarCropStyle` in `lib/utils.ts`): a saved AvatarCrop
// produces an absolutely-positioned `<img>` inside an `overflow:hidden;
// position:relative` container, sized so the crop rectangle maps onto the
// container's full area. Square-in-source-pixels crops survive any source aspect
// ratio without distortion.
import { useEffect, useRef, useState } from "react";
import type { AvatarCrop, SourceRectAvatarCrop } from "@marinara-engine/shared";
import { useTranslation as useUiTranslation } from "react-i18next";
import { defaultCropPx, keyboardCropStep, MIN_CROP_SIZE_PX, type CropPx } from "../../lib/avatar-default-crop";
import { cn, isLegacyAvatarCrop } from "../../lib/utils";

type DragHandle = "pan" | "tl" | "tr" | "bl" | "br";

const MIN_CROP_PX = MIN_CROP_SIZE_PX;
/** Drawn size of a corner handle. */
const HANDLE_VISUAL_PX = 16;
/** Touch target around it — the usual 44px mobile minimum. */
const HANDLE_TOUCH_PX = 44;
/** Clear space around the image, so a crop that reaches the image edge (the
 *  default for square images) still shows its whole frame and corner handles. */
const STAGE_GUTTER_PX = 12;
/** The stage's usual footprint; the image gives up the gutter. */
export const AVATAR_CROP_STAGE_PX = 360;

interface AvatarCropStageOptions {
  /** Image URL or data URL to crop. */
  src: string;
  /** Currently saved crop. Pass null when none has been set. Accepts the legacy
   *  shape for read; on first interaction the stage writes the current shape. */
  crop: AvatarCrop | null;
  /** Fired on every change (drag, corner resize, reset). Always emits the
   *  current source-rectangle shape. */
  onChange: (next: SourceRectAvatarCrop) => void;
  /** Footprint in px, gutter included: the image fits in what the gutter leaves. */
  width?: number;
  height?: number;
  /** Draws an image smaller than the stage larger, so there is room to drag. */
  enlarge?: boolean;
}

export function useAvatarCropStage({
  src,
  crop,
  onChange,
  width = AVATAR_CROP_STAGE_PX,
  height = AVATAR_CROP_STAGE_PX,
  enlarge = false,
}: AvatarCropStageOptions) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  // A drag keeps shares of the image, not pixels: the stage can change size while the pointer is down.
  const [dragCrop, setDragCrop] = useState<SourceRectAvatarCrop | null>(null);

  const dragRef = useRef<{
    handle: DragHandle;
    startX: number;
    startY: number;
    startCrop: SourceRectAvatarCrop;
  } | null>(null);

  // Initialize / reinitialize when source changes
  useEffect(() => {
    dragRef.current = null;
    setNatural(null);
    setDragCrop(null);
  }, [src]);

  // Cached images are the dominant case in practice (the persona/character
  // panel just rendered a thumbnail of the same URL), and the browser fires
  // the `load` event so quickly that React's onLoad listener can miss it
  // even with `key={src}` forcing a remount. After every render, if the IMG
  // is already complete and we haven't initialized yet, run handleImgLoad
  // ourselves. The `natural == null` guard makes this a no-op once initialized.
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0 && natural === null) {
      handleImgLoad();
    }
  });

  const handleImgLoad = () => {
    const img = imgRef.current;
    if (!img) return;
    setNatural({ w: img.naturalWidth || 1, h: img.naturalHeight || 1 });
    // Intentionally DO NOT emit on init: opening the editor on an existing
    // avatar shouldn't dirty the form. The first actual drag / corner-resize /
    // reset is what commits the (possibly identical) value upstream. Live
    // preview still reads cropPx so it stays in sync with the overlay.
  };

  // Display dimensions: the image fits inside the stage, never upscaled past its
  // natural size unless asked to. The drawing box matches these dims so cropPx
  // coords are also image-pixel coords (in the displayed scale).
  const maxW = width - 2 * STAGE_GUTTER_PX;
  const maxH = height - 2 * STAGE_GUTTER_PX;
  const scale = natural ? Math.min(maxW / natural.w, maxH / natural.h, enlarge ? Infinity : 1) : 1;
  const imgRect = natural ? { w: natural.w * scale, h: natural.h * scale } : null;

  // The square follows the parent's `crop` prop (e.g. parent reloaded form data,
  // or the saved crop arrived late after initial mount), so a late crop is never
  // replaced by the default centered max-square on first interaction. Only a drag
  // in flight has a square of its own; the parent's crop mirrors it, unless the
  // parent refused the change, and then the square goes back when the drag ends.
  const cropPx = imgRect && cropToPx(dragCrop ?? crop, imgRect.w, imgRect.h);

  const onPointerDown = (e: React.PointerEvent, handle: DragHandle) => {
    if (!cropPx || !imgRect) return;
    e.preventDefault();
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: pxToCrop(cropPx, imgRect.w, imgRect.h),
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d || !imgRect) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    const W = imgRect.w;
    const H = imgRect.h;
    const start = cropToPx(d.startCrop, W, H);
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

    const nextCrop = pxToCrop(next, W, H);
    setDragCrop(nextCrop);
    onChange(nextCrop);
  };

  const onPointerUp = () => {
    dragRef.current = null;
    setDragCrop(null);
  };

  const reset = () => {
    if (!imgRect) return;
    onChange(pxToCrop(defaultCropPx(imgRect.w, imgRect.h), imgRect.w, imgRect.h));
  };

  // The keyboard's way to crop (QC panel 5, p7-11): with the square focused, arrows move it and Shift+arrows
  // resize it (Right / Down larger, Left / Up smaller, from its top-left corner).
  const onCropKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!cropPx || !imgRect) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = keyboardCropStep(cropPx, imgRect.w, imgRect.h, event.key, event.shiftKey);
    if (!next) return;
    event.preventDefault();
    onChange(pxToCrop(next, imgRect.w, imgRect.h));
  };

  // Live preview reads cropPx (instant) rather than the saved crop prop, so the
  // preview stays in sync with the overlay even between onChange ticks.
  const previewCrop: SourceRectAvatarCrop | null = imgRect && cropPx && pxToCrop(cropPx, imgRect.w, imgRect.h);

  return {
    reset,
    previewCrop,
    stage: {
      src,
      imgRef,
      imgRect,
      cropPx,
      maxW,
      maxH,
      handleImgLoad,
      onCropKeyDown,
      onPointerDown,
      onPointerMove,
      onPointerUp,
    },
  };
}

/** Draws what `useAvatarCropStage` holds. */
export function AvatarCropStage({
  stage: {
    src,
    imgRef,
    imgRect,
    cropPx,
    maxW,
    maxH,
    handleImgLoad,
    onCropKeyDown,
    onPointerDown,
    onPointerMove,
    onPointerUp,
  },
  alt,
  keysHintId,
  className,
}: {
  stage: ReturnType<typeof useAvatarCropStage>["stage"];
  alt: string;
  /** The text that explains the keys. */
  keysHintId?: string;
  className?: string;
}) {
  const { t: localizeUi } = useUiTranslation();
  return (
    // A gutter around the image so the frame and corner handles are never clipped at the image edge (#7323). Only the
    // image and its dimming are clipped; the inner box is sized to the displayed image exactly, so overlay coords are
    // also image coords.
    <div className={cn("select-none", className)} style={{ padding: STAGE_GUTTER_PX }}>
      <div
        className="relative"
        style={{
          width: imgRect?.w ?? maxW,
          height: imgRect?.h ?? maxH,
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
              cropSize={cropPx.size}
              onPointerDown={(e) => onPointerDown(e, "tl")}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
            />
            <CornerHandle
              pos="tr"
              cropSize={cropPx.size}
              onPointerDown={(e) => onPointerDown(e, "tr")}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
            />
            <CornerHandle
              pos="bl"
              cropSize={cropPx.size}
              onPointerDown={(e) => onPointerDown(e, "bl")}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
            />
            <CornerHandle
              pos="br"
              cropSize={cropPx.size}
              onPointerDown={(e) => onPointerDown(e, "br")}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function CornerHandle({
  pos,
  cropSize,
  onPointerDown,
  onPointerMove,
  onPointerUp,
}: {
  pos: "tl" | "tr" | "bl" | "br";
  cropSize: number;
  onPointerDown: (e: React.PointerEvent) => void;
  onPointerMove: (e: React.PointerEvent) => void;
  onPointerUp: () => void;
}) {
  // The visible square stays small, but a 16px target is roughly 4mm on a phone
  // and misses far more often than it hits. Wrap it in a 44px transparent target
  // (the standard mobile minimum) that reaches mostly *outward* from the crop
  // corner: it intrudes only `HANDLE_VISUAL_PX / 2` into the crop box, and never
  // more than a third of it, so the four corners cannot swallow the pan area of
  // a small crop. The crop stage does not clip it, so it stays whole at the
  // image edge too (on phones the stage trims its sideways reach to the gutter;
  // the drawn square fits).
  const inset = HANDLE_TOUCH_PX - Math.min(HANDLE_VISUAL_PX / 2, cropSize / 3);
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

/** The crop for a square on an image drawn at `w` x `h`. */
function pxToCrop({ x, y, size }: CropPx, w: number, h: number): SourceRectAvatarCrop {
  return { srcX: x / w, srcY: y / h, srcWidth: size / w, srcHeight: size / h };
}

/** The square for a saved crop on an image drawn at `w` x `h`. */
function cropToPx(crop: AvatarCrop | null, w: number, h: number): CropPx {
  // Legacy crop OR null → the default square (centred, near the top of a tall picture): the legacy zoom/pan model
  // can't be losslessly mapped without a render-time round-trip. Legacy data still
  // renders correctly via getAvatarCropStyle's transform path; the overlay just shows
  // a fresh selection the user can adjust precisely.
  if (!crop || isLegacyAvatarCrop(crop)) return defaultCropPx(w, h);
  // srcWidth and srcHeight refer to the same square in source pixels by
  // design, so scaling either one through the displayed dim gives the
  // same value. Trust srcWidth as canonical.
  // Smaller than MIN_CROP_PX is fine here: a crop made on a larger stage must not
  // grow because someone opens or moves it on a small one.
  const size = Math.min(crop.srcWidth * w, w, h);
  return { x: clamp(crop.srcX * w, 0, w - size), y: clamp(crop.srcY * h, 0, h - size), size };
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
  // a minimum size, or to the room there is when a small crop has less than that.
  const fit = (wanted: number, room: number) => clamp(wanted, Math.min(MIN_CROP_PX, room), room);
  if (handle === "br") {
    const px = startBR.x + dx;
    const py = startBR.y + dy;
    const size = fit(Math.min(px - startTL.x, py - startTL.y), Math.min(W - startTL.x, H - startTL.y));
    return { x: startTL.x, y: startTL.y, size };
  }
  if (handle === "tl") {
    const px = startTL.x + dx;
    const py = startTL.y + dy;
    const size = fit(Math.min(startBR.x - px, startBR.y - py), Math.min(startBR.x, startBR.y));
    return { x: startBR.x - size, y: startBR.y - size, size };
  }
  if (handle === "tr") {
    const anchor = { x: startTL.x, y: startBR.y };
    const px = startBR.x + dx;
    const py = startTL.y + dy;
    const size = fit(Math.min(px - anchor.x, anchor.y - py), Math.min(W - anchor.x, anchor.y));
    return { x: anchor.x, y: anchor.y - size, size };
  }
  // bl
  const anchor = { x: startBR.x, y: startTL.y };
  const px = startTL.x + dx;
  const py = startBR.y + dy;
  const size = fit(Math.min(anchor.x - px, py - anchor.y), Math.min(anchor.x, H - anchor.y));
  return { x: anchor.x - size, y: anchor.y, size };
}
