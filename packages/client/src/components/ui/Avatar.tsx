import { useState, type CSSProperties, type ReactNode } from "react";
import { cn, getAvatarCropStyle } from "../../lib/utils";

export type AvatarSize = "xs" | "sm" | "md" | "lg" | "xl" | "2xl" | "3xl" | "4xl";
export type AvatarShape = "circle" | "rounded" | "square";

const SIZE_CLASS: Record<AvatarSize, string> = {
  xs: "h-5 w-5",
  sm: "h-6 w-6",
  md: "h-7 w-7",
  lg: "h-8 w-8",
  xl: "h-9 w-9",
  "2xl": "h-10 w-10",
  "3xl": "h-12 w-12",
  "4xl": "h-14 w-14",
};

const SHAPE_CLASS: Record<AvatarShape, string> = {
  circle: "rounded-full",
  rounded: "rounded-lg",
  square: "rounded-none",
};

interface AvatarProps {
  /** The picture. Without one, or when it fails to load, the fallback shows instead. */
  src?: string | null;
  /** The name the picture carries for screen readers. Leave empty for a decorative avatar. */
  alt?: string;
  /** A saved avatar crop, applied exactly as `getAvatarCropStyle` does elsewhere. */
  crop?: Parameters<typeof getAvatarCropStyle>[0];
  size?: AvatarSize;
  shape?: AvatarShape;
  /** Initials, an icon or anything else shown when there is no picture. */
  fallback?: ReactNode;
  /** Classes for the fallback's contents, merged over `flex h-full w-full items-center justify-center`. */
  fallbackClassName?: string;
  /** Classes added to the frame only while the fallback shows, such as a placeholder gradient or shadow. */
  fallbackFrameClassName?: string;
  /** Classes for the frame, merged last so a site can set its own size, radius, ring or position. */
  className?: string;
  /** Classes for the picture, merged over `h-full w-full object-cover`. */
  imgClassName?: string;
  /** Inline styles for the frame, such as a computed position. */
  style?: CSSProperties;
  loading?: "lazy" | "eager";
  decoding?: "async" | "sync" | "auto";
  draggable?: boolean;
}

/**
 * One avatar frame: a sized and shaped clipped box holding a picture with its saved crop, or a fallback
 * (initials or an icon) when there is no picture or it cannot be loaded. A crop places the picture absolutely
 * and larger than the frame, so the frame is always `position: relative` and `overflow-hidden`.
 */
export function Avatar({
  src,
  alt = "",
  crop,
  size = "md",
  shape = "circle",
  fallback,
  fallbackClassName,
  fallbackFrameClassName,
  className,
  imgClassName,
  style,
  loading,
  decoding,
  draggable = false,
}: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  // A remembered failure belongs to the source it failed for: returning to that source later deserves a retry, and
  // the previous fallback must not stick when an editor swaps between two pictures.
  const [lastSrc, setLastSrc] = useState(src);
  if (lastSrc !== src) {
    setLastSrc(src);
    setFailedSrc(null);
  }
  const showImage = Boolean(src) && failedSrc !== src;

  return (
    <span
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden",
        SIZE_CLASS[size],
        SHAPE_CLASS[shape],
        className,
        !showImage && fallbackFrameClassName,
      )}
      style={style}
    >
      {showImage && src ? (
        <img
          src={src}
          alt={alt}
          loading={loading}
          decoding={decoding}
          draggable={draggable}
          // !m-0: inside a message, `.mari-message-content img` adds a margin that shifts the picture out of its crop.
          className={cn("!m-0 h-full w-full object-cover", imgClassName)}
          style={getAvatarCropStyle(crop)}
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <span
          className={cn("flex h-full w-full items-center justify-center", fallbackClassName)}
          role={alt ? "img" : undefined}
          aria-label={alt || undefined}
          aria-hidden={alt ? undefined : true}
        >
          {fallback}
        </span>
      )}
    </span>
  );
}
