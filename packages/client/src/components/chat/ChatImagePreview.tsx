import type { ImgHTMLAttributes } from "react";
import { CHAT_IMAGE_PREVIEW_WIDTH } from "@marinara-engine/shared";
import { galleryPreviewUrl, type PreviewWidth } from "../../lib/image-previews";

/** Only gallery pictures have cached previews. External/data URLs keep their existing behavior. */
export function ChatImagePreview({
  src,
  mobileWidth = CHAT_IMAGE_PREVIEW_WIDTH,
  desktopWidth,
  ...props
}: ImgHTMLAttributes<HTMLImageElement> & {
  alt: string;
  mobileWidth?: PreviewWidth;
  /** For a grid of small tiles. Without it a wide window loads the original, which a picture in a message needs. */
  desktopWidth?: PreviewWidth;
}) {
  const preview = src && galleryPreviewUrl(src, mobileWidth);
  return (
    <picture className="contents">
      {preview !== src && <source media="(max-width: 767px)" srcSet={preview} />}
      <img
        loading="lazy"
        decoding="async"
        {...props}
        src={src && desktopWidth ? galleryPreviewUrl(src, desktopWidth) : src}
      />
    </picture>
  );
}
